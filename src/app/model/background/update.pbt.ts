import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { DirMode, OcrResultResponse } from "../../../entities/ocr";
import { asJobId, just, nothing, type JobId, type Maybe, type Rect } from "../../../shared/model";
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

const arbMaybeJobId: fc.Arbitrary<Maybe<JobId>> = fc.oneof(
  fc.constant(nothing<JobId>()),
  arbJobId.map((id) => just(id)),
);

const arbDir: fc.Arbitrary<DirMode> = fc.constantFrom("auto", "v", "h");

const arbRect: fc.Arbitrary<Rect> = fc.record({
  x: fc.integer({ min: 0, max: 500 }),
  y: fc.integer({ min: 0, max: 500 }),
  width: fc.integer({ min: 10, max: 400 }),
  height: fc.integer({ min: 10, max: 400 }),
});

const arbResponse: fc.Arbitrary<OcrResultResponse> = fc.oneof(
  fc.constant<OcrResultResponse>({ kind: "cancelled" }),
  fc.constant<OcrResultResponse>({ kind: "error", error: "ocr-failed" }),
  fc
    .record({ text: fc.constantFrom("", "  ", "認識テキスト"), copied: fc.boolean() })
    .map(({ text, copied }): OcrResultResponse => ({ kind: "ok", text, copied, thumb: nothing() })),
);

const arbBackgroundMsg: fc.Arbitrary<BackgroundMsg> = fc.oneof(
  fc
    .record({
      jobId: arbJobId,
      tabId: arbMaybeTabId,
      windowId: arbMaybeTabId,
      rect: arbRect,
      scale: fc.constantFrom(
        { kind: "dpr" as const, dpr: 1 },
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
      thumb: fc.constantFrom(
        nothing<string>(),
        just("javascript:alert(1)"),
        just("data:image/jpeg;base64,AA=="),
      ),
    })
    .map((p): BackgroundMsg => ({ kind: "ProgressReported", ...p })),
  fc
    .record({ jobId: arbMaybeJobId, senderTabId: arbMaybeTabId })
    .map((p): BackgroundMsg => ({ kind: "CancelRequested", ...p })),
  fc
    .record({ jobId: arbJobId, response: arbResponse })
    .map((p): BackgroundMsg => ({ kind: "CaptureCompleted", ...p })),
  fc
    .record({ jobId: arbJobId, error: fc.constant("boom") })
    .map((p): BackgroundMsg => ({ kind: "CaptureFailed", ...p })),
);

function assertSyncConsistency(model: BackgroundModel, cmds: readonly BackgroundCmd[]): void {
  const expectedIds = Object.values(model.jobs)
    .filter((j) => !j.cancelled)
    .map((j) => j.id);
  for (const cmd of cmds) {
    if (cmd.kind === "SyncRunningJobs") {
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

describe("Background Mealy machine invariants (subcoalgebra & race-safety PBT)", () => {
  it("preserves job lifecycle, cancellation dominance, and SyncRunningJobs consistency", async () => {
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
});
