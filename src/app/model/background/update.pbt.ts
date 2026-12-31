import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { DirMode, OcrResultResponse } from "../../../entities/ocr";
import {
  asClipId,
  asJobId,
  just,
  nothing,
  toSafeImageDataUrl,
  type JobId,
  type Maybe,
  isNonEmptyRect,
  type NonEmptyRect,
} from "../../../shared/model";
import type { BackgroundCmd } from "./cmd";
import type { BackgroundMsg } from "./msg";
import { INITIAL_BACKGROUND_MODEL, type BackgroundModel } from "./state";
import { updateBackground } from "./update";

const arbJobId: fc.Arbitrary<JobId> = fc
  .constantFrom("job-1", "job-2", "job-3")
  .map((id) => asJobId(id));

const arbMaybeTabId: fc.Arbitrary<Maybe<number>> = fc.oneof(
  fc.constant(nothing<number>()),
  fc.constantFrom(1, 2).map((id) => just(id)),
);

const arbDir: fc.Arbitrary<DirMode> = fc.constantFrom("auto", "v", "h");

const arbRect: fc.Arbitrary<NonEmptyRect> = fc
  .record({
    x: fc.integer({ min: 0, max: 500 }),
    y: fc.integer({ min: 0, max: 500 }),
    width: fc.integer({ min: 10, max: 400 }),
    height: fc.integer({ min: 10, max: 400 }),
  })
  .filter(isNonEmptyRect);

const arbResponse: fc.Arbitrary<OcrResultResponse> = fc.oneof(
  fc.constant<OcrResultResponse>({ kind: "cancelled" }),
  fc.constant<OcrResultResponse>({ kind: "error", error: "ocr-failed" }),
  fc
    .record({ text: fc.constantFrom("", "  ", "認識テキスト"), copied: fc.boolean() })
    .map(({ text, copied }): OcrResultResponse => ({ kind: "ok", text, copied, thumb: nothing() })),
);

const arbTab = arbMaybeTabId.map((tabId) =>
  tabId.kind === "just" ? just({ id: tabId.value, url: nothing<string>() }) : nothing(),
);

/** Requests that keep nothing in the model: each is handed on as one command. */
const arbRequest: fc.Arbitrary<BackgroundMsg> = fc.oneof(
  arbTab.map((tab): BackgroundMsg => ({ kind: "OcrToggleRequested", tab })),
  arbTab.map((tab): BackgroundMsg => ({ kind: "ClipboardToggleRequested", tab })),
  fc.constant<BackgroundMsg>({ kind: "WarmRequested" }),
  fc.constant<BackgroundMsg>({ kind: "ClipboardWriteRequested", requestId: "r1", text: "写し" }),
  fc.constant<BackgroundMsg>({ kind: "ClipDeleteRequested", id: asClipId("clip-1") }),
  fc.constant<BackgroundMsg>({ kind: "ClipsClearRequested" }),
);

const arbBackgroundMsg: fc.Arbitrary<BackgroundMsg> = fc.oneof(
  fc
    .record({
      jobId: arbJobId,
      tabId: arbMaybeTabId,
      windowId: arbMaybeTabId,
      rect: arbRect,
      scale: fc.constantFrom(
        { kind: "viewport" as const, size: { width: 800, height: 600 } },
        { kind: "viewport" as const, size: { width: 390, height: 844 } },
      ),
      dir: arbDir,
    })
    .map((p): BackgroundMsg => ({ kind: "CaptureRequested", ...p })),
  fc
    .record({
      jobId: arbJobId,
      tabId: arbMaybeTabId,
      status: fc.constantFrom("", "認識中..."),
      progress: fc.double({ min: -0.5, max: 1.5, noNaN: true }),
      thumb: fc.constantFrom("", "data:image/jpeg;base64,AA==").map(toSafeImageDataUrl),
    })
    .map((p): BackgroundMsg => ({ kind: "ProgressReported", ...p })),
  fc.record({ jobId: arbJobId }).map((p): BackgroundMsg => ({ kind: "CancelRequested", ...p })),
  fc
    .record({ jobId: arbJobId, response: arbResponse })
    .map((p): BackgroundMsg => ({ kind: "CaptureCompleted", ...p })),
  fc
    .record({ jobId: arbJobId, error: fc.constant("boom") })
    .map((p): BackgroundMsg => ({ kind: "CaptureFailed", ...p })),
  fc
    .record({ tabId: fc.constantFrom(1, 2), open: fc.boolean() })
    .map((p): BackgroundMsg => ({ kind: "OverlayToggled", ...p })),
  arbRequest,
);

function assertSyncConsistency(model: BackgroundModel, cmds: readonly BackgroundCmd[]): void {
  const expectedIds = Object.values(model.jobs)
    .filter((j) => !j.cancelled)
    .map((j) => j.id);
  for (const cmd of cmds) {
    if (cmd.kind === "SaveRunningJobs") {
      expect(cmd.jobs.map((j) => j.id)).toEqual(expectedIds);
    }
  }
}

function assertCancellationRaceSafety(
  prev: BackgroundModel,
  msg: BackgroundMsg,
  next: BackgroundModel,
  cmds: readonly BackgroundCmd[],
): void {
  if (msg.kind === "ProgressReported") {
    const prevJob = prev.jobs[msg.jobId];
    if (!prevJob || prevJob.cancelled) {
      expect(cmds).toEqual([]);
    }
  }
  if (msg.kind === "CaptureCompleted") {
    expect(next.jobs[msg.jobId]).toBeUndefined();
    const prevJob = prev.jobs[msg.jobId];
    if (prevJob?.cancelled || msg.response.kind === "cancelled") {
      expect(cmds).toContainEqual({
        kind: "ReplyCapture",
        jobId: msg.jobId,
        response: { kind: "cancelled" },
        clip: nothing(),
      });
    }
  }
  if (msg.kind === "CaptureFailed") {
    expect(next.jobs[msg.jobId]).toBeUndefined();
    expect(cmds).toContainEqual({
      kind: "ReplyCapture",
      jobId: msg.jobId,
      response: { kind: "error", error: msg.error },
      clip: nothing(),
    });
  }
}

describe("Background update: invariants that hold after any sequence of messages", () => {
  it("preserves job lifecycle, cancellation dominance, and SaveRunningJobs consistency", async () => {
    await fc.assert(
      fc.property(fc.array(arbBackgroundMsg, { minLength: 1, maxLength: 50 }), (msgs) => {
        msgs.reduce<BackgroundModel>((model, msg) => {
          const [nextModel, cmds] = updateBackground(model, msg);
          assertSyncConsistency(nextModel, cmds);
          assertCancellationRaceSafety(model, msg, nextModel, cmds);
          for (const job of Object.values(nextModel.jobs)) {
            expect(job.progress).toBeGreaterThanOrEqual(0);
            expect(job.progress).toBeLessThanOrEqual(1);
          }
          return nextModel;
        }, INITIAL_BACKGROUND_MODEL);
      }),
      { numRuns: 150 },
    );
  });

  it("hands a request on as one command and leaves the model as it was", async () => {
    await fc.assert(
      fc.property(fc.array(arbBackgroundMsg, { maxLength: 20 }), arbRequest, (history, request) => {
        const model = history.reduce<BackgroundModel>(
          (current, msg) => updateBackground(current, msg)[0],
          INITIAL_BACKGROUND_MODEL,
        );
        const [next, cmds] = updateBackground(model, request);
        expect(next).toEqual(model);
        expect(cmds).toHaveLength(1);
      }),
      { numRuns: 150 },
    );
  });

  it("names as overlay tab only the tab that last reported its overlay open", async () => {
    await fc.assert(
      fc.property(fc.array(arbBackgroundMsg, { maxLength: 50 }), (msgs) => {
        msgs.reduce<BackgroundModel>((model, msg) => {
          const [next] = updateBackground(model, msg);
          if (msg.kind === "OverlayToggled") {
            expect(next.overlayTabId).toEqual(msg.open ? just(msg.tabId) : nothing());
          } else if (msg.kind !== "CaptureRequested") {
            expect(next.overlayTabId).toEqual(model.overlayTabId);
          }
          return next;
        }, INITIAL_BACKGROUND_MODEL);
      }),
      { numRuns: 150 },
    );
  });
});
