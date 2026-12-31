import { isCopySepId, parseClipItems } from "../../../entities/clip";
import { isDirMode, parseRunningJobs } from "../../../entities/ocr";
import {
  COPY_SEP_STORAGE_KEY,
  CLIP_STORAGE_KEY,
  RUNNING_JOBS_STORAGE_KEY,
  SETTINGS_STORAGE_KEY,
} from "../../../shared/config";
import { isRecord } from "../../../shared/lib/guard";
import { Effect, fromMaybe, just, nothing, relayWire, type Maybe } from "../../../shared/model";
import type { ContentCmd } from "./cmd";
import type { ContentMsg } from "./msg";
import { contentPerform, type ContentAnswers, type ContentEffect, type ContentOp } from "./ops";

type Outcome = ContentEffect<Maybe<ContentMsg>>;
type CmdOf<K extends ContentCmd["kind"]> = Extract<ContentCmd, { readonly kind: K }>;

const NO_ITEMS: Record<string, unknown> = {};

function hydrateStorage(): Outcome {
  return Effect.gen(function* () {
    const local = fromMaybe(
      NO_ITEMS,
      yield* contentPerform({
        kind: "ReadLocalStorage",
        keys: [SETTINGS_STORAGE_KEY, CLIP_STORAGE_KEY, COPY_SEP_STORAGE_KEY],
      }),
    );
    const session = fromMaybe(
      NO_ITEMS,
      yield* contentPerform({ kind: "ReadSessionStorage", key: RUNNING_JOBS_STORAGE_KEY }),
    );
    const settings = local[SETTINGS_STORAGE_KEY];
    const dir = isRecord(settings) ? settings["dir"] : undefined;
    const copySepId = local[COPY_SEP_STORAGE_KEY];
    const clips = local[CLIP_STORAGE_KEY];
    const runningJobs = session[RUNNING_JOBS_STORAGE_KEY];
    return just({
      kind: "StorageHydrated",
      dir: isDirMode(dir) ? just(dir) : nothing(),
      copySepId: isCopySepId(copySepId) ? just(copySepId) : nothing(),
      clips: Array.isArray(clips) ? just(parseClipItems(clips)) : nothing(),
      runningJobs: Array.isArray(runningJobs) ? just(parseRunningJobs(runningJobs)) : nothing(),
    });
  });
}

const FRAME_WAIT_MS = 32;
const PAINT_SETTLE_MS = 16;
const PAINT_SCOPE = "paint";

/** Two frames and a short settle; a frame that does not come in time ends the wait at once. */
function waitCleanPaint({ rect, overlapsToast }: CmdOf<"WaitCleanPaint">): Outcome {
  return Effect.gen(function* () {
    const first = yield* contentPerform({ kind: "WaitForFrame", withinMs: FRAME_WAIT_MS });
    const second =
      first === "arrived"
        ? yield* contentPerform({ kind: "WaitForFrame", withinMs: FRAME_WAIT_MS })
        : first;
    if (second === "arrived") {
      yield* contentPerform({ kind: "Sleep", ms: PAINT_SETTLE_MS, scope: PAINT_SCOPE });
    }
    const jobId = yield* contentPerform({ kind: "CreateJobId" });
    return just({ kind: "CleanPaintReady", jobId, rect, overlapsToast });
  });
}

function captureAndRunOcr({ jobId, rect, dir }: CmdOf<"CaptureAndRunOcr">): Outcome {
  return Effect.gen(function* () {
    const size = yield* contentPerform({ kind: "ReadViewportSize" });
    const answered = yield* contentPerform({
      kind: "RequestCapture",
      request: { kind: "ocr:capture", jobId, rect, scale: { kind: "viewport", size }, dir },
    });
    if (answered.ok) {
      return just({ kind: "OcrResponseReceived", jobId, response: answered.value });
    }
    const message = answered.error.contextInvalidated
      ? "拡張機能が更新されました。ページを再読み込みしてください"
      : `OCR失敗: ${answered.error.message}`;
    return just({ kind: "OcrRequestFailed", jobId, message });
  });
}

function copyTextFallback({ jobId, text }: CmdOf<"CopyTextFallback">): Outcome {
  return Effect.gen(function* () {
    const ok = yield* contentPerform({ kind: "CopyText", text });
    return just({ kind: "CopyFallbackFinished", jobId, ok, charCount: text.length });
  });
}

function copyClipItem({ id, text }: CmdOf<"CopyClipItem">): Outcome {
  return Effect.gen(function* () {
    const ok = yield* contentPerform({ kind: "CopyText", text });
    return ok ? just({ kind: "ClipboardCopiedOne", id }) : nothing();
  });
}

function copyBatchClips({ text }: CmdOf<"CopyBatchClips">): Outcome {
  return Effect.gen(function* () {
    const ok = yield* contentPerform({ kind: "CopyText", text });
    return ok ? just({ kind: "ClipboardBatchCopied", charCount: text.length }) : nothing();
  });
}

function dispatchAfter({ delayMs, scope, msg }: CmdOf<"DispatchAfter">): Outcome {
  return Effect.gen(function* () {
    const woke = yield* contentPerform({ kind: "Sleep", ms: delayMs, scope });
    return woke === "elapsed" ? just(msg) : nothing();
  });
}

const SCROLL_SCOPE = "scroll";

/** A later request replaces a waiting one. Reduced motion scrolls at once, without animation. */
function scrollFocusedClipIntoView({ delayMs }: CmdOf<"ScrollFocusedClipIntoView">): Outcome {
  return Effect.gen(function* () {
    yield* contentPerform({ kind: "CancelSleeps", scope: SCROLL_SCOPE });
    const reduced = yield* contentPerform({ kind: "ReadReducedMotion" });
    if (!reduced && delayMs > 0) {
      const woke = yield* contentPerform({ kind: "Sleep", ms: delayMs, scope: SCROLL_SCOPE });
      if (woke === "cancelled") {
        return nothing();
      }
    }
    yield* contentPerform({ kind: "ScrollFocusedClip", behavior: reduced ? "auto" : "smooth" });
    return nothing();
  });
}

const CLOCK_SCOPE = "clock";

/** One watch at a time: a new one replaces the one still waiting. */
function watchClock({ afterMs }: CmdOf<"WatchClock">): Outcome {
  return Effect.gen(function* () {
    yield* contentPerform({ kind: "CancelSleeps", scope: CLOCK_SCOPE });
    if (afterMs > 0) {
      const woke = yield* contentPerform({ kind: "Sleep", ms: afterMs, scope: CLOCK_SCOPE });
      if (woke === "cancelled") {
        return nothing();
      }
    }
    return just({ kind: "ClockTicked", now: yield* contentPerform({ kind: "ReadNow" }) });
  });
}

export const contentCmdProgram = relayWire<
  ContentCmd,
  ContentOp,
  ContentAnswers,
  Maybe<ContentMsg>
>(
  {
    HydrateStorage: hydrateStorage,
    WaitCleanPaint: waitCleanPaint,
    CaptureAndRunOcr: captureAndRunOcr,
    CopyTextFallback: copyTextFallback,
    CopyClipItem: copyClipItem,
    CopyBatchClips: copyBatchClips,
    DispatchAfter: dispatchAfter,
    ScrollFocusedClipIntoView: scrollFocusedClipIntoView,
    WatchClock: watchClock,
  },
  nothing(),
);
