import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { asJobId, isNonEmptyRect, type JobId, type Rect } from "../../../shared/model";
import type { OffscreenMsg } from "./msg";
import type { OcrRunRequest } from "./ops";
import { INITIAL_OFFSCREEN_MODEL, type OffscreenModel } from "./state";
import { updateOffscreen } from "./update";

const MAX_CANCELLED_JOBS = 64;

const arbJobId: fc.Arbitrary<JobId> = fc
  .constantFrom("job-1", "job-2", "job-3")
  .map((id) => asJobId(id));

const arbRequest: fc.Arbitrary<OcrRunRequest> = fc
  .record({
    jobId: arbJobId,
    tabId: fc.constantFrom(1, 2),
    rect: fc.constant<Rect>({ x: 0, y: 0, width: 10, height: 10 }).filter(isNonEmptyRect),
  })
  .map((p): OcrRunRequest => ({
    ...p,
    dataUrl: "data:image/png;base64,AA==",
    scale: { kind: "viewport", size: { width: 800, height: 600 } },
    dir: "auto",
  }));

const arbOffscreenMsg: fc.Arbitrary<OffscreenMsg> = fc.oneof(
  arbRequest.map((request): OffscreenMsg => ({ kind: "RunRequested", request })),
  fc
    .record({
      status: fc.constantFrom("", "認識中...", "解析中..."),
      progress: fc.double({ min: -0.5, max: 1.5, noNaN: true }),
      now: fc.integer({ min: 0, max: 1000 }),
    })
    .map((p): OffscreenMsg => ({ kind: "ProgressEmitted", ...p })),
  arbJobId.map((jobId): OffscreenMsg => ({ kind: "CancelReceived", jobId })),
  arbJobId.map((jobId): OffscreenMsg => ({ kind: "JobFinished", jobId })),
);

function waitingIds(model: OffscreenModel): readonly JobId[] {
  return model.queue.map((request) => request.jobId);
}

describe("Offscreen update: invariants that hold after any sequence of messages", () => {
  it("enforces idle/cancelled progress suppression, deduplicated cancellations, and clean finish", async () => {
    await fc.assert(
      fc.property(fc.array(arbOffscreenMsg, { minLength: 1, maxLength: 50 }), (msgs) => {
        msgs.reduce<OffscreenModel>((model, msg) => {
          const [nextModel, cmds] = updateOffscreen(model, msg);

          expect(new Set(nextModel.cancelledJobIds).size).toBe(nextModel.cancelledJobIds.length);
          expect(nextModel.cancelledJobIds.length).toBeLessThanOrEqual(MAX_CANCELLED_JOBS);

          if (msg.kind === "ProgressEmitted") {
            if (
              model.active.kind !== "running" ||
              model.cancelledJobIds.includes(model.active.jobId)
            ) {
              expect(cmds).toEqual([]);
            }
          }
          if (msg.kind === "JobFinished") {
            expect(nextModel.cancelledJobIds).not.toContain(msg.jobId);
          }
          for (const cmd of cmds) {
            if (cmd.kind === "SendProgressToBackground") {
              expect(cmd.message.progress).toBeGreaterThanOrEqual(0);
              expect(cmd.message.progress).toBeLessThanOrEqual(1);
            }
          }

          return nextModel;
        }, INITIAL_OFFSCREEN_MODEL);
      }),
      { numRuns: 150 },
    );
  });

  it("runs one job at a time: a job starts only into an idle slot, and nothing waits while idle", async () => {
    await fc.assert(
      fc.property(fc.array(arbOffscreenMsg, { minLength: 1, maxLength: 50 }), (msgs) => {
        msgs.reduce<OffscreenModel>((model, msg) => {
          const [nextModel, cmds] = updateOffscreen(model, msg);
          const started = cmds.flatMap((cmd) => (cmd.kind === "RunOcrJob" ? [cmd.request] : []));

          expect(started.length).toBeLessThanOrEqual(1);
          for (const request of started) {
            expect(model.active.kind === "idle" || msg.kind === "JobFinished").toBe(true);
            expect(nextModel.active).toMatchObject({ kind: "running", jobId: request.jobId });
          }
          if (nextModel.active.kind === "idle") {
            expect(nextModel.queue).toEqual([]);
          }
          for (const cmd of cmds) {
            if (cmd.kind === "SendRunReply") {
              expect(waitingIds(nextModel)).not.toContain(cmd.jobId);
            }
          }

          return nextModel;
        }, INITIAL_OFFSCREEN_MODEL);
      }),
      { numRuns: 150 },
    );
  });
});
