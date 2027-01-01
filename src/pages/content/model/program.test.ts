import { describe, expect, it } from "vitest";
import { interpret } from "../../../shared/api";
import {
  asClipId,
  asJobId,
  err,
  just,
  nothing,
  ok,
  type AsyncHandler,
} from "../../../shared/model";
import {
  CLIP_STORAGE_KEY,
  COPY_SEP_STORAGE_KEY,
  RUNNING_JOBS_STORAGE_KEY,
  SETTINGS_STORAGE_KEY,
} from "../../../shared/config";
import type { ContentCmd } from "./cmd";
import type { ContentOp, ContentSignature } from "./signature";
import { contentCmdProgram } from "./program";

type ContentOutcomes = { readonly [K in keyof ContentSignature]: ContentSignature[K]["out"] };

type Scripted = Partial<ContentOutcomes>;

/** Handlers that touch nothing: they record each op and answer from the script. */
function recording(script: Scripted, trace: ContentOp[]): AsyncHandler<ContentSignature> {
  const answer =
    <K extends ContentOp["kind"]>(kind: K, fallback: ContentOutcomes[K]) =>
    (op: ContentOp) => {
      trace.push(op);
      return Promise.resolve(script[kind] ?? fallback);
    };
  return {
    ReadLocalStorage: answer("ReadLocalStorage", nothing()),
    ReadSessionStorage: answer("ReadSessionStorage", nothing()),
    WriteLocalStorage: answer("WriteLocalStorage", undefined),
    "ocr:warm": answer("ocr:warm", undefined),
    "ocr:cancel": answer("ocr:cancel", undefined),
    "clips:delete": answer("clips:delete", undefined),
    "clips:clear": answer("clips:clear", undefined),
    WaitForFrame: answer("WaitForFrame", "arrived"),
    CreateJobId: answer("CreateJobId", asJobId("made")),
    ReadViewportSize: answer("ReadViewportSize", { width: 800, height: 600 }),
    ReadNow: answer("ReadNow", 5000),
    "ocr:capture": answer("ocr:capture", ok(nothing())),
    CopyOnPage: answer("CopyOnPage", true),
    "clipboard:write": answer("clipboard:write", ok(just({ ok: false }))),
    Sleep: answer("Sleep", "elapsed"),
    CancelSleeps: answer("CancelSleeps", undefined),
    FocusClipboardSearch: answer("FocusClipboardSearch", undefined),
    BlurClipboardSearch: answer("BlurClipboardSearch", undefined),
    ReadReducedMotion: answer("ReadReducedMotion", false),
    ScrollFocusedClip: answer("ScrollFocusedClip", undefined),
    Reply: answer("Reply", undefined),
  };
}

async function run(cmd: ContentCmd, script: Scripted = {}) {
  const trace: ContentOp[] = [];
  const endMsg = await interpret(contentCmdProgram(cmd), recording(script, trace), undefined);
  return { kinds: trace.map((op) => op.kind), trace, endMsg };
}

const jobId = asJobId("job-1");
const rect = { x: 1, y: 2, width: 30, height: 40 };

describe("contentCmdProgram", () => {
  it("reads both stores and keeps only the stored values that have the right shape", async () => {
    const empty = await run({ kind: "HydrateStorage" });
    expect(empty.kinds).toEqual(["ReadLocalStorage", "ReadSessionStorage"]);
    expect(empty.endMsg).toEqual(
      just({
        kind: "StorageHydrated",
        dir: nothing(),
        copySepId: nothing(),
        clips: nothing(),
        runningJobs: nothing(),
      }),
    );

    const stored = await run(
      { kind: "HydrateStorage" },
      {
        ReadLocalStorage: just({
          [SETTINGS_STORAGE_KEY]: { dir: "v" },
          [COPY_SEP_STORAGE_KEY]: 42,
          [CLIP_STORAGE_KEY]: [{ id: "c", text: 1, createdAt: 1 }],
        }),
        ReadSessionStorage: just({ [RUNNING_JOBS_STORAGE_KEY]: "not a list" }),
      },
    );
    expect(stored.endMsg).toEqual(
      just({
        kind: "StorageHydrated",
        dir: just("v"),
        copySepId: nothing(),
        clips: just([]),
        runningJobs: nothing(),
      }),
    );
  });

  it("waits two frames and a settle before naming the job", async () => {
    const { kinds, endMsg } = await run({ kind: "WaitCleanPaint", rect, overlapsToast: true });
    expect(kinds).toEqual(["WaitForFrame", "WaitForFrame", "Sleep", "CreateJobId"]);
    expect(endMsg).toEqual(
      just({ kind: "CleanPaintReady", jobId: asJobId("made"), rect, overlapsToast: true }),
    );
  });

  it("stops waiting for a paint as soon as a frame does not come", async () => {
    const { kinds, endMsg } = await run(
      { kind: "WaitCleanPaint", rect, overlapsToast: false },
      { WaitForFrame: "timedOut" },
    );
    expect(kinds).toEqual(["WaitForFrame", "CreateJobId"]);
    expect(endMsg).toEqual(
      just({ kind: "CleanPaintReady", jobId: asJobId("made"), rect, overlapsToast: false }),
    );
  });

  it("asks for a capture at the viewport's size and words a failure by its cause", async () => {
    const cmd: ContentCmd = { kind: "CaptureAndRunOcr", jobId, rect, dir: "auto" };
    const answered = await run(cmd, { "ocr:capture": ok(just({ kind: "cancelled" })) });
    expect(answered.trace[1]).toEqual({
      kind: "ocr:capture",
      jobId,
      rect,
      scale: { kind: "viewport", size: { width: 800, height: 600 } },
      dir: "auto",
    });
    expect(answered.endMsg).toEqual(
      just({ kind: "OcrResponseReceived", jobId, response: just({ kind: "cancelled" }) }),
    );

    const failure = (contextInvalidated: boolean) =>
      run(cmd, { "ocr:capture": err({ message: "boom", contextInvalidated }) });
    expect((await failure(false)).endMsg).toEqual(
      just({ kind: "OcrRequestFailed", jobId, message: "OCR失敗: boom" }),
    );
    expect((await failure(true)).endMsg).toEqual(
      just({
        kind: "OcrRequestFailed",
        jobId,
        message: "拡張機能が更新されました。ページを再読み込みしてください",
      }),
    );
  });

  it("reports a copy only when it succeeded, except the fallback, which always reports", async () => {
    const id = asClipId("c1");
    const one: ContentCmd = { kind: "CopyClipItem", id, text: "abc" };
    const batch: ContentCmd = { kind: "CopyBatchClips", text: "abcd" };
    const fallback: ContentCmd = { kind: "CopyTextFallback", jobId, text: "abcde" };

    expect((await run(one)).endMsg).toEqual(just({ kind: "ClipboardCopiedOne", id }));
    expect((await run(batch)).endMsg).toEqual(just({ kind: "ClipboardBatchCopied", charCount: 4 }));
    expect((await run(one, { CopyOnPage: false })).endMsg).toEqual(nothing());
    expect((await run(batch, { CopyOnPage: false })).endMsg).toEqual(nothing());
    expect((await run(fallback, { CopyOnPage: false })).endMsg).toEqual(
      just({ kind: "CopyFallbackFinished", jobId, ok: false, charCount: 5 }),
    );
  });

  it("asks background to copy only when the page could not, and reports its answer", async () => {
    const one: ContentCmd = { kind: "CopyClipItem", id: asClipId("c1"), text: "abc" };
    const onPage = await run(one);
    expect(onPage.trace).toEqual([{ kind: "CopyOnPage", text: "abc" }]);

    const asked = await run(one, {
      CopyOnPage: false,
      "clipboard:write": ok(just({ ok: true })),
    });
    expect(asked.trace).toEqual([
      { kind: "CopyOnPage", text: "abc" },
      { kind: "clipboard:write", text: "abc" },
    ]);
    expect(asked.endMsg).toEqual(just({ kind: "ClipboardCopiedOne", id: asClipId("c1") }));

    const unsent = { message: "boom", contextInvalidated: false };
    for (const answer of [err(unsent), ok(nothing()), ok(just({ ok: false }))]) {
      const failed = await run(one, { CopyOnPage: false, "clipboard:write": answer });
      expect(failed.endMsg).toEqual(nothing());
    }
  });

  it("delivers a delayed message only when the sleep was not cancelled", async () => {
    const msg = { kind: "ToastRemoved", id: "t" } as const;
    const cmd: ContentCmd = { kind: "DispatchAfter", delayMs: 170, scope: "toast:t", msg };
    const elapsed = await run(cmd);
    expect(elapsed.trace).toEqual([{ kind: "Sleep", ms: 170, scope: "toast:t" }]);
    expect(elapsed.endMsg).toEqual(just(msg));
    expect((await run(cmd, { Sleep: "cancelled" })).endMsg).toEqual(nothing());
  });

  it("reads the clock at once or after a wait, replacing a waiting watch, and gives way to a later one", async () => {
    const atOnce = await run({ kind: "WatchClock", afterMs: 0 });
    expect(atOnce.kinds).toEqual(["CancelSleeps", "ReadNow"]);
    expect(atOnce.endMsg).toEqual(just({ kind: "ClockTicked", now: 5000 }));

    const later = await run({ kind: "WatchClock", afterMs: 10_000 });
    expect(later.trace).toEqual([
      { kind: "CancelSleeps", scope: "clock" },
      { kind: "Sleep", ms: 10_000, scope: "clock" },
      { kind: "ReadNow" },
    ]);

    const replaced = await run({ kind: "WatchClock", afterMs: 10_000 }, { Sleep: "cancelled" });
    expect(replaced.kinds).toEqual(["CancelSleeps", "Sleep"]);
    expect(replaced.endMsg).toEqual(nothing());
  });

  it("scrolls after the delay, replacing a waiting scroll, and gives way to a later one", async () => {
    const cmd: ContentCmd = { kind: "ScrollFocusedClipIntoView", delayMs: 120 };
    expect((await run(cmd)).trace).toEqual([
      { kind: "CancelSleeps", scope: "scroll" },
      { kind: "ReadReducedMotion" },
      { kind: "Sleep", ms: 120, scope: "scroll" },
      { kind: "ScrollFocusedClip", behavior: "smooth" },
    ]);
    expect((await run(cmd, { Sleep: "cancelled" })).kinds).toEqual([
      "CancelSleeps",
      "ReadReducedMotion",
      "Sleep",
    ]);
  });

  it("scrolls at once without animation under reduced motion, and at once with no delay", async () => {
    const delayed: ContentCmd = { kind: "ScrollFocusedClipIntoView", delayMs: 120 };
    expect((await run(delayed, { ReadReducedMotion: true })).trace.slice(2)).toEqual([
      { kind: "ScrollFocusedClip", behavior: "auto" },
    ]);
    expect((await run({ kind: "ScrollFocusedClipIntoView", delayMs: 0 })).trace.slice(2)).toEqual([
      { kind: "ScrollFocusedClip", behavior: "smooth" },
    ]);
  });
});
