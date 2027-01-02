import { isCopySepId, parseClipItems } from "../../../entities/clip";
import { isWritingMode, parseRunningJobs } from "../../../entities/ocr";
import {
  COPY_SEP_STORAGE_KEY,
  CLIP_STORAGE_KEY,
  RUNNING_JOBS_STORAGE_KEY,
  SETTINGS_STORAGE_KEY,
} from "../../../shared/config";
import { isArray, isRecord } from "../../../shared/lib/guard";
import {
  bind,
  Effect,
  fromMaybe,
  just,
  nothing,
  createWire,
  maybe,
  performedWith,
  pure,
  type Maybe,
} from "../../../shared/model";
import type { ContentCmd, ContentCmdSignature } from "./cmd";
import type { ContentMsg } from "./msg";
import { contentPerform, type ContentEffect, type ContentSignature } from "./signature";

type CmdProgram = ContentEffect<Maybe<ContentMsg>>;
type CmdOf<K extends ContentCmd["kind"]> = Extract<ContentCmd, { readonly kind: K }>;

const NO_ITEMS: Readonly<Record<string, unknown>> = {};

function hydrateStorage(): CmdProgram {
  return Effect.gen(function* () {
    const local = fromMaybe(
      yield* contentPerform({
        kind: "ReadLocalExtensionStorage",
        keys: [SETTINGS_STORAGE_KEY, CLIP_STORAGE_KEY, COPY_SEP_STORAGE_KEY],
      }),
      NO_ITEMS,
    );
    const session = fromMaybe(
      yield* contentPerform({ kind: "ReadSessionExtensionStorage", key: RUNNING_JOBS_STORAGE_KEY }),
      NO_ITEMS,
    );
    const settings = local[SETTINGS_STORAGE_KEY];
    const writingMode = isRecord(settings) ? settings["dir"] : undefined;
    const copySepId = local[COPY_SEP_STORAGE_KEY];
    const clips = local[CLIP_STORAGE_KEY];
    const runningJobs = session[RUNNING_JOBS_STORAGE_KEY];
    return just({
      kind: "StorageHydrated",
      writingMode: isWritingMode(writingMode) ? just(writingMode) : nothing(),
      copySepId: isCopySepId(copySepId) ? just(copySepId) : nothing(),
      clips: isArray(clips) ? just(parseClipItems(clips)) : nothing(),
      runningJobs: isArray(runningJobs) ? just(parseRunningJobs(runningJobs)) : nothing(),
    });
  });
}

const FRAME_WAIT_MS = 32;
const PAINT_SETTLE_MS = 16;
const PAINT_SCOPE = "paint";

/** Two frames and a short settle; a frame that does not come in time ends the wait at once. */
function waitForRepaintWithoutExtensionUi({
  rect,
  overlapsToast,
}: CmdOf<"WaitForRepaintWithoutExtensionUi">): CmdProgram {
  return Effect.gen(function* () {
    const first = yield* contentPerform({ kind: "WaitForAnimationFrame", withinMs: FRAME_WAIT_MS });
    const second =
      first === "arrived"
        ? yield* contentPerform({ kind: "WaitForAnimationFrame", withinMs: FRAME_WAIT_MS })
        : first;
    if (second === "arrived") {
      yield* contentPerform({ kind: "Sleep", ms: PAINT_SETTLE_MS, scope: PAINT_SCOPE });
    }
    const jobId = yield* contentPerform({ kind: "CreateJobId" });
    return just({ kind: "RepaintedWithoutExtensionUi", jobId, rect, overlapsToast });
  });
}

function captureAndRunOcr({ jobId, rect, writingMode }: CmdOf<"CaptureAndRunOcr">): CmdProgram {
  return Effect.gen(function* () {
    const size = yield* contentPerform({ kind: "ReadViewportSize" });
    const asked = yield* contentPerform({
      kind: "ocr:capture",
      jobId,
      rect,
      scale: { kind: "viewport", size },
      writingMode,
    });
    if (asked.ok) {
      return just({ kind: "OcrReplyReceived", jobId, response: asked.value });
    }
    const message = asked.error.contextInvalidated
      ? "拡張機能が更新されました。ページを再読み込みしてください"
      : `OCR失敗: ${asked.error.message}`;
    return just({ kind: "OcrRequestFailed", jobId, message });
  });
}

/** On the page if it lets us; otherwise by asking background, which copies in its own document. */
function copyText(text: string): ContentEffect<boolean> {
  return Effect.gen(function* () {
    if (yield* contentPerform({ kind: "CopyText", text })) {
      return true;
    }
    const asked = yield* contentPerform({ kind: "clipboard:write", text });
    return asked.ok && maybe(asked.value, false, (response) => response.ok);
  });
}

function copyTextFallback({ jobId, text }: CmdOf<"CopyTextFallback">): CmdProgram {
  return Effect.gen(function* () {
    const ok = yield* copyText(text);
    return just({ kind: "CopyFallbackFinished", jobId, ok, charCount: text.length });
  });
}

function copyClip({ id, text }: CmdOf<"CopyClip">): CmdProgram {
  return Effect.gen(function* () {
    const ok = yield* copyText(text);
    return ok ? just({ kind: "ClipCopied", id }) : nothing();
  });
}

function copySelectedClips({ text }: CmdOf<"CopySelectedClips">): CmdProgram {
  return Effect.gen(function* () {
    const ok = yield* copyText(text);
    return ok ? just({ kind: "SelectedClipsCopied", charCount: text.length }) : nothing();
  });
}

function dispatchAfter({ delayMs, scope, msg }: CmdOf<"DispatchAfter">): CmdProgram {
  return Effect.gen(function* () {
    const woke = yield* contentPerform({ kind: "Sleep", ms: delayMs, scope });
    return woke === "elapsed" ? just(msg) : nothing();
  });
}

const SCROLL_SCOPE = "scroll";

/** A later request replaces a waiting one. Reduced motion scrolls at once, without animation. */
function scrollToClipAtCursorAfter({ delayMs }: CmdOf<"ScrollToClipAtCursorAfter">): CmdProgram {
  return Effect.gen(function* () {
    yield* contentPerform({ kind: "CancelSleeps", scope: SCROLL_SCOPE });
    const reduced = yield* contentPerform({ kind: "ReadReducedMotion" });
    if (!reduced && delayMs > 0) {
      const woke = yield* contentPerform({ kind: "Sleep", ms: delayMs, scope: SCROLL_SCOPE });
      if (woke === "cancelled") {
        return nothing();
      }
    }
    yield* contentPerform({ kind: "ScrollToClipAtCursor", behavior: reduced ? "auto" : "smooth" });
    return nothing();
  });
}

const CLOCK_SCOPE = "clock";

/** One watch at a time: a new one replaces the one still waiting. */
function watchClock({ afterMs }: CmdOf<"WatchClock">): CmdProgram {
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

const performed = performedWith<ContentSignature, Maybe<ContentMsg>>(nothing());

export const contentCmdProgram: (cmd: ContentCmd) => CmdProgram = createWire<
  ContentCmdSignature,
  ContentSignature
>({
  HydrateStorage: hydrateStorage,
  WaitForRepaintWithoutExtensionUi: waitForRepaintWithoutExtensionUi,
  CaptureAndRunOcr: captureAndRunOcr,
  CopyTextFallback: copyTextFallback,
  CopyClip: copyClip,
  CopySelectedClips: copySelectedClips,
  DispatchAfter: dispatchAfter,
  ScrollToClipAtCursorAfter: scrollToClipAtCursorAfter,
  WatchClock: watchClock,
  BlurClipSearch: performed,
  CancelSleeps: performed,
  FocusClipSearch: performed,
  "ocr:warm": performed,
  "ocr:cancel": performed,
  "clips:delete": performed,
  "clips:edit": performed,
  "clips:revertToExtracted": performed,
  "clips:clear": performed,
  WriteLocalExtensionStorage: performed,
  Reply: performed,
});

const ended = (): CmdProgram => pure(nothing());

/**
 * What is run in place of a command's program when a handler stopped it: the job it held is
 * still ended. A selection whose wait was stopped has no job yet, so one is named for it here,
 * and it fails as a request does.
 */
export const contentKilledProgram = (signal: string): ((cmd: ContentCmd) => CmdProgram) =>
  createWire<ContentCmdSignature, ContentSignature>({
    CaptureAndRunOcr: ({ jobId }) =>
      pure(just({ kind: "OcrRequestFailed", jobId, message: `OCR失敗: ${signal}` })),
    WaitForRepaintWithoutExtensionUi: () =>
      bind(contentPerform({ kind: "CreateJobId" }), (jobId) =>
        pure(just({ kind: "OcrRequestFailed", jobId, message: `OCR失敗: ${signal}` })),
      ),
    CopyTextFallback: ({ jobId, text }) =>
      pure(just({ kind: "CopyFallbackFinished", jobId, ok: false, charCount: text.length })),
    HydrateStorage: ended,
    CopyClip: ended,
    CopySelectedClips: ended,
    DispatchAfter: ended,
    ScrollToClipAtCursorAfter: ended,
    WatchClock: ended,
    BlurClipSearch: ended,
    CancelSleeps: ended,
    FocusClipSearch: ended,
    "ocr:warm": ended,
    "ocr:cancel": ended,
    "clips:delete": ended,
    "clips:edit": ended,
    "clips:revertToExtracted": ended,
    "clips:clear": ended,
    WriteLocalExtensionStorage: ended,
    Reply: ended,
  });
