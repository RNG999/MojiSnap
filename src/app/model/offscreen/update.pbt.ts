import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { asJobId, isSafeImageDataUrl, type JobId } from "../../../shared/model";
import type { OffscreenMsg } from "./msg";
import { INITIAL_OFFSCREEN_MODEL, type OffscreenModel } from "./state";
import { updateOffscreen } from "./update";

const arbJobId: fc.Arbitrary<JobId> = fc
  .constantFrom("job-1", "job-2", "job-3")
  .map((id) => asJobId(id));

const arbOffscreenMsg: fc.Arbitrary<OffscreenMsg> = fc.oneof(
  fc
    .record({ jobId: arbJobId, tabId: fc.constantFrom(1, 2) })
    .map((p): OffscreenMsg => ({ kind: "JobStarted", ...p })),
  fc
    .record({
      status: fc.constantFrom("", "認識中...", "解析中..."),
      progress: fc.double({ min: -0.5, max: 1.5, noNaN: true }),
      now: fc.integer({ min: 0, max: 1000 }),
    })
    .map((p): OffscreenMsg => ({ kind: "ProgressEmitted", ...p })),
  fc
    .record({
      jobId: arbJobId,
      tabId: fc.constantFrom(1, 2),
      thumb: fc.constant<string>("data:image/jpeg;base64,AA==").filter(isSafeImageDataUrl),
    })
    .map((p): OffscreenMsg => ({ kind: "ThumbnailReady", ...p })),
  arbJobId.map((jobId): OffscreenMsg => ({ kind: "CancelReceived", jobId })),
  arbJobId.map((jobId): OffscreenMsg => ({ kind: "JobFinished", jobId })),
);

describe("Offscreen Mealy machine invariants (subcoalgebra & cancellation PBT)", () => {
  it("enforces idle/cancelled progress suppression, deduplicated cancellations, and clean finish", async () => {
    await fc.assert(
      fc.property(fc.array(arbOffscreenMsg, { minLength: 1, maxLength: 50 }), (msgs) => {
        msgs.reduce<OffscreenModel>((model, msg) => {
          const [nextModel, cmds] = updateOffscreen(model, msg);

          expect(new Set(nextModel.cancelledJobIds).size).toBe(nextModel.cancelledJobIds.length);

          if (msg.kind === "ProgressEmitted") {
            if (
              model.active.kind !== "running" ||
              model.cancelledJobIds.includes(model.active.jobId)
            ) {
              expect(cmds).toEqual([]);
            }
          }
          if (msg.kind === "ThumbnailReady" && model.cancelledJobIds.includes(msg.jobId)) {
            expect(cmds).toEqual([]);
          }
          if (msg.kind === "JobFinished") {
            expect(nextModel.cancelledJobIds).not.toContain(msg.jobId);
            if (nextModel.active.kind === "running") {
              expect(nextModel.active.jobId).not.toBe(msg.jobId);
            }
          }
          for (const cmd of cmds) {
            expect(cmd.message.progress).toBeGreaterThanOrEqual(0);
            expect(cmd.message.progress).toBeLessThanOrEqual(1);
          }

          return nextModel;
        }, INITIAL_OFFSCREEN_MODEL);
      }),
      { numRuns: 150 },
    );
  });
});
