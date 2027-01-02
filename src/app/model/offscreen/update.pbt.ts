import * as fc from "fast-check";
import { assert, describe, expect, it } from "vitest";
import { asJobId, isNonEmptyRect, type JobId, type Rect } from "../../../shared/model";
import {
  jobCallNo,
  receivedMsg,
  backgroundToOffscreen,
  type BackgroundToOffscreenRequest,
} from "../../../entities/messaging";
import type { OffscreenMsg } from "./msg";
import type { OcrRunRequest } from "./signature";
import { INITIAL_OFFSCREEN_MODEL, type OffscreenModel } from "./state";
import { updateOffscreen } from "./update";
import { isOwnSender } from "../../../shared/api";

const ownSender = { id: "x" };
assert(isOwnSender(ownSender, { id: "x" }));
const OWN = ownSender;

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
    writingMode: "auto",
  }));

const told = (msg: BackgroundToOffscreenRequest): OffscreenMsg => ({
  kind: "Background",
  msg: receivedMsg(backgroundToOffscreen, msg, "r1", OWN),
});

const arbOffscreenMsg: fc.Arbitrary<OffscreenMsg> = fc.oneof(
  arbRequest.map((request) => told({ target: "offscreen", kind: "ocr:run", ...request })),
  fc
    .record({
      status: fc.constantFrom("", "認識中...", "解析中..."),
      progress: fc.double({ min: -0.5, max: 1.5, noNaN: true }),
      now: fc.integer({ min: 0, max: 1000 }),
    })
    .map((p): OffscreenMsg => ({ kind: "ProgressEmitted", ...p })),
  arbJobId.map((jobId) => told({ target: "offscreen", kind: "ocr:cancel", jobId })),
  arbJobId.map((jobId): OffscreenMsg => ({ kind: "JobFinished", jobId })),
);

function waitingIds(model: OffscreenModel): readonly JobId[] {
  return model.queue.map((request) => request.jobId);
}

/** The jobs a run request is held for: the one running and those waiting. A job is a call, so two runs of one job at once would share a number. */
function heldIds(model: OffscreenModel): readonly JobId[] {
  return [...waitingIds(model), ...(model.active.kind === "running" ? [model.active.jobId] : [])];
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
            if (cmd.kind === "ocr:progress") {
              expect(cmd.progress).toBeGreaterThanOrEqual(0);
              expect(cmd.progress).toBeLessThanOrEqual(1);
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
            if (cmd.kind === "Reply") {
              expect(waitingIds(nextModel).map(jobCallNo)).not.toContain(cmd.callNo);
            }
          }

          return nextModel;
        }, INITIAL_OFFSCREEN_MODEL);
      }),
      { numRuns: 150 },
    );
  });

  it("replies to a run request it cannot take with an error, and keeps nothing of it", async () => {
    await fc.assert(
      fc.property(
        fc.array(arbOffscreenMsg, { maxLength: 20 }),
        arbRequest,
        fc.constantFrom<Partial<Pick<OcrRunRequest, "dataUrl">> & { readonly rect?: Rect }>(
          { dataUrl: "data:image/jpeg;base64,AA==" },
          { dataUrl: "https://example.com/a.png" },
          { dataUrl: "" },
          { rect: { x: 0, y: 0, width: 0, height: 10 } },
          { rect: { x: 0, y: 0, width: 10, height: 0 } },
        ),
        (msgs, request, broken) => {
          const model = msgs.reduce<OffscreenModel>(
            (acc, msg) => updateOffscreen(acc, msg)[0],
            INITIAL_OFFSCREEN_MODEL,
          );
          const jobId = asJobId("not-taken");
          expect(
            updateOffscreen(
              model,
              told({ target: "offscreen", kind: "ocr:run", ...request, ...broken, jobId }),
            ),
          ).toEqual([
            model,
            [
              {
                kind: "Reply",
                callNo: jobCallNo(jobId),
                response: { kind: "error", error: "OCR 入力データが不正です" },
              },
            ],
          ]);
        },
      ),
      { numRuns: 100 },
    );
  });

  it("replies to what background sent exactly once: at once, by a command that will, or by keeping the job", async () => {
    const arbSent: fc.Arbitrary<BackgroundToOffscreenRequest> = fc.oneof(
      fc.constant<BackgroundToOffscreenRequest>({ target: "offscreen", kind: "ocr:warm" }),
      arbJobId.map((jobId) => ({ target: "offscreen", kind: "ocr:cancel", jobId }) as const),
      fc
        .string()
        .map((text) => ({ target: "offscreen", kind: "systemClipboard:write", text }) as const),
      arbRequest.map((request) => ({ target: "offscreen", kind: "ocr:run", ...request }) as const),
    );
    await fc.assert(
      fc.property(fc.array(arbOffscreenMsg, { maxLength: 20 }), arbSent, (msgs, sent) => {
        const model = msgs.reduce<OffscreenModel>(
          (acc, msg) => updateOffscreen(acc, msg)[0],
          INITIAL_OFFSCREEN_MODEL,
        );
        const msg = receivedMsg(backgroundToOffscreen, sent, "probe", OWN);
        fc.pre(msg.kind !== "ocr:run" || !heldIds(model).includes(msg.jobId));
        const [next, cmds] = updateOffscreen(model, { kind: "Background", msg });
        const replies = cmds.filter(
          (cmd) =>
            (cmd.kind === "Reply" || cmd.kind === "WriteSystemClipboard") &&
            cmd.callNo === msg.callNo,
        );
        const kept = msg.kind === "ocr:run" && heldIds(next).includes(msg.jobId);

        expect(replies.length + (kept ? 1 : 0)).toBe(1);
      }),
      { numRuns: 300 },
    );
  });
});
