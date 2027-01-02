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
import { contentCmdProgram, contentKilledProgram } from "./program";

type ContentOutcomes = { readonly [K in keyof ContentSignature]: ContentSignature[K]["out"] };

type Scripted = Partial<ContentOutcomes>;

/** Handlers that touch nothing: they record each op and give its outcome from the script. */
function recording(script: Scripted, trace: ContentOp[]): AsyncHandler<ContentSignature> {
  const scriptedOr =
    <K extends ContentOp["kind"]>(kind: K, fallback: ContentOutcomes[K]) =>
    (op: ContentOp) => {
      trace.push(op);
      return Promise.resolve(script[kind] ?? fallback);
    };
  return {
    ReadLocalExtensionStorage: scriptedOr("ReadLocalExtensionStorage", nothing()),
    ReadSessionExtensionStorage: scriptedOr("ReadSessionExtensionStorage", nothing()),
    WriteLocalExtensionStorage: scriptedOr("WriteLocalExtensionStorage", undefined),
    "ocr:warm": scriptedOr("ocr:warm", undefined),
    "ocr:cancel": scriptedOr("ocr:cancel", undefined),
    "clips:delete": scriptedOr("clips:delete", undefined),
    "clips:edit": scriptedOr("clips:edit", undefined),
    "clips:revertToExtracted": scriptedOr("clips:revertToExtracted", undefined),
    "clips:clear": scriptedOr("clips:clear", undefined),
    WaitForAnimationFrame: scriptedOr("WaitForAnimationFrame", "arrived"),
    CreateJobId: scriptedOr("CreateJobId", asJobId("made")),
    ReadViewportSize: scriptedOr("ReadViewportSize", { width: 800, height: 600 }),
    ReadNow: scriptedOr("ReadNow", 5000),
    "ocr:capture": scriptedOr("ocr:capture", ok(nothing())),
    CopyText: scriptedOr("CopyText", true),
    "clipboard:write": scriptedOr("clipboard:write", ok(just({ ok: false }))),
    Sleep: scriptedOr("Sleep", "elapsed"),
    CancelSleeps: scriptedOr("CancelSleeps", undefined),
    FocusClipSearch: scriptedOr("FocusClipSearch", undefined),
    BlurClipSearch: scriptedOr("BlurClipSearch", undefined),
    ReadReducedMotion: scriptedOr("ReadReducedMotion", false),
    ScrollToClipAtCursor: scriptedOr("ScrollToClipAtCursor", undefined),
    Reply: scriptedOr("Reply", undefined),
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
    expect(empty.kinds).toEqual(["ReadLocalExtensionStorage", "ReadSessionExtensionStorage"]);
    expect(empty.endMsg).toEqual(
      just({
        kind: "StorageHydrated",
        writingMode: nothing(),
        copySepId: nothing(),
        clips: nothing(),
        runningJobs: nothing(),
      }),
    );

    const stored = await run(
      { kind: "HydrateStorage" },
      {
        ReadLocalExtensionStorage: just({
          [SETTINGS_STORAGE_KEY]: { dir: "v" },
          [COPY_SEP_STORAGE_KEY]: 42,
          [CLIP_STORAGE_KEY]: [{ id: "c", text: 1, createdAt: 1 }],
        }),
        ReadSessionExtensionStorage: just({ [RUNNING_JOBS_STORAGE_KEY]: "not a list" }),
      },
    );
    expect(stored.endMsg).toEqual(
      just({
        kind: "StorageHydrated",
        writingMode: just("v"),
        copySepId: nothing(),
        clips: just([]),
        runningJobs: nothing(),
      }),
    );
  });

  it("waits two frames and a settle before naming the job", async () => {
    const { kinds, endMsg } = await run({
      kind: "WaitForRepaintWithoutExtensionUi",
      rect,
      overlapsToast: true,
    });
    expect(kinds).toEqual([
      "WaitForAnimationFrame",
      "WaitForAnimationFrame",
      "Sleep",
      "CreateJobId",
    ]);
    expect(endMsg).toEqual(
      just({
        kind: "RepaintedWithoutExtensionUi",
        jobId: asJobId("made"),
        rect,
        overlapsToast: true,
      }),
    );
  });

  it("stops waiting for a paint as soon as a frame does not come", async () => {
    const { kinds, endMsg } = await run(
      { kind: "WaitForRepaintWithoutExtensionUi", rect, overlapsToast: false },
      { WaitForAnimationFrame: "timedOut" },
    );
    expect(kinds).toEqual(["WaitForAnimationFrame", "CreateJobId"]);
    expect(endMsg).toEqual(
      just({
        kind: "RepaintedWithoutExtensionUi",
        jobId: asJobId("made"),
        rect,
        overlapsToast: false,
      }),
    );
  });

  it("asks for a capture at the viewport's size and words a failure by its cause", async () => {
    const cmd: ContentCmd = { kind: "CaptureAndRunOcr", jobId, rect, writingMode: "auto" };
    const ran = await run(cmd, { "ocr:capture": ok(just({ kind: "cancelled" })) });
    expect(ran.trace[1]).toEqual({
      kind: "ocr:capture",
      jobId,
      rect,
      scale: { kind: "viewport", size: { width: 800, height: 600 } },
      writingMode: "auto",
    });
    expect(ran.endMsg).toEqual(
      just({ kind: "OcrReplyReceived", jobId, response: just({ kind: "cancelled" }) }),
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
    const one: ContentCmd = { kind: "CopyClip", id, text: "abc" };
    const batch: ContentCmd = { kind: "CopySelectedClips", text: "abcd" };
    const fallback: ContentCmd = { kind: "CopyTextFallback", jobId, text: "abcde" };

    expect((await run(one)).endMsg).toEqual(just({ kind: "ClipCopied", id }));
    expect((await run(batch)).endMsg).toEqual(just({ kind: "SelectedClipsCopied", charCount: 4 }));
    expect((await run(one, { CopyText: false })).endMsg).toEqual(nothing());
    expect((await run(batch, { CopyText: false })).endMsg).toEqual(nothing());
    expect((await run(fallback, { CopyText: false })).endMsg).toEqual(
      just({ kind: "CopyFallbackFinished", jobId, ok: false, charCount: 5 }),
    );
  });

  it("asks background to copy only when the page could not, and reports its response", async () => {
    const one: ContentCmd = { kind: "CopyClip", id: asClipId("c1"), text: "abc" };
    const onPage = await run(one);
    expect(onPage.trace).toEqual([{ kind: "CopyText", text: "abc" }]);

    const asked = await run(one, {
      CopyText: false,
      "clipboard:write": ok(just({ ok: true })),
    });
    expect(asked.trace).toEqual([
      { kind: "CopyText", text: "abc" },
      { kind: "clipboard:write", text: "abc" },
    ]);
    expect(asked.endMsg).toEqual(just({ kind: "ClipCopied", id: asClipId("c1") }));

    const unsent = { message: "boom", contextInvalidated: false };
    for (const outcome of [err(unsent), ok(nothing()), ok(just({ ok: false }))]) {
      const failed = await run(one, { CopyText: false, "clipboard:write": outcome });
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
    const cmd: ContentCmd = { kind: "ScrollToClipAtCursorAfter", delayMs: 120 };
    expect((await run(cmd)).trace).toEqual([
      { kind: "CancelSleeps", scope: "scroll" },
      { kind: "ReadReducedMotion" },
      { kind: "Sleep", ms: 120, scope: "scroll" },
      { kind: "ScrollToClipAtCursor", behavior: "smooth" },
    ]);
    expect((await run(cmd, { Sleep: "cancelled" })).kinds).toEqual([
      "CancelSleeps",
      "ReadReducedMotion",
      "Sleep",
    ]);
  });

  it("scrolls at once without animation under reduced motion, and at once with no delay", async () => {
    const delayed: ContentCmd = { kind: "ScrollToClipAtCursorAfter", delayMs: 120 };
    expect((await run(delayed, { ReadReducedMotion: true })).trace.slice(2)).toEqual([
      { kind: "ScrollToClipAtCursor", behavior: "auto" },
    ]);
    expect((await run({ kind: "ScrollToClipAtCursorAfter", delayMs: 0 })).trace.slice(2)).toEqual([
      { kind: "ScrollToClipAtCursor", behavior: "smooth" },
    ]);
  });
});

async function runKilled(cmd: ContentCmd) {
  const trace: ContentOp[] = [];
  const program = contentKilledProgram("handler broke")(cmd);
  return { trace, endMsg: await interpret(program, recording({}, trace), undefined) };
}

describe("contentKilledProgram", () => {
  it("ends a killed OCR request as a failed one, with the signal in its message", async () => {
    const { trace, endMsg } = await runKilled({
      kind: "CaptureAndRunOcr",
      jobId,
      rect,
      writingMode: "auto",
    });
    expect(trace).toEqual([]);
    expect(endMsg).toEqual(
      just({ kind: "OcrRequestFailed", jobId, message: "OCR失敗: handler broke" }),
    );
  });

  it("ends a killed copy as one that did not work", async () => {
    const { endMsg } = await runKilled({ kind: "CopyTextFallback", jobId, text: "abcde" });
    expect(endMsg).toEqual(just({ kind: "CopyFallbackFinished", jobId, ok: false, charCount: 5 }));
  });

  it("names a job for a selection whose wait was killed, and fails it as a request", async () => {
    const { trace, endMsg } = await runKilled({
      kind: "WaitForRepaintWithoutExtensionUi",
      rect,
      overlapsToast: true,
    });
    expect(trace.map((op) => op.kind)).toEqual(["CreateJobId"]);
    expect(endMsg).toEqual(
      just({ kind: "OcrRequestFailed", jobId: asJobId("made"), message: "OCR失敗: handler broke" }),
    );
  });

  it("does nothing for a command that holds no job", async () => {
    const { trace, endMsg } = await runKilled({ kind: "HydrateStorage" });
    expect(trace).toEqual([]);
    expect(endMsg).toEqual(nothing());
  });
});
