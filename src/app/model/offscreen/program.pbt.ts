import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { jobCallNo } from "../../../entities/messaging";
import { interpret } from "../../../shared/api";
import { asJobId, bind, just, nothing, ok, pure, type AsyncHandler } from "../../../shared/model";
import type { OcrResultResponse } from "../../../entities/ocr";
import { finishingJob } from "./program";
import { jobPerform, type JobEffect, type OffscreenOp, type OffscreenSignature } from "./signature";

const jobId = asJobId("job-1");

type Step =
  | { readonly kind: "copy"; readonly text: string }
  | { readonly kind: "end"; readonly error: string };

const arbStep: fc.Arbitrary<Step> = fc.oneof(
  { weight: 4, arbitrary: fc.record({ kind: fc.constant("copy"), text: fc.string() }) },
  { weight: 1, arbitrary: fc.record({ kind: fc.constant("end"), error: fc.string() }) },
);

/** A body that performs its steps in order and returns `last`, unless one of them ends the job. */
function bodyOf(steps: readonly Step[], last: OcrResultResponse): JobEffect<OcrResultResponse> {
  return steps.reduceRight<JobEffect<OcrResultResponse>>(
    (rest, step) =>
      step.kind === "copy"
        ? bind(jobPerform({ kind: "CopyText", text: step.text }), () => rest)
        : bind(
            jobPerform({ kind: "EndJob", response: { kind: "error", error: step.error } }),
            () => rest,
          ),
    pure(last),
  );
}

function recording(ops: OffscreenOp[]): AsyncHandler<OffscreenSignature> {
  const note =
    <T>(outcome: T) =>
    (op: OffscreenOp) => {
      ops.push(op);
      return outcome;
    };
  return {
    "ocr:progress": note(undefined),
    ReadJobCancelled: note(false),
    CancelJob: note(undefined),
    CropImage: note(ok(nothing())),
    RecognizeText: note(ok("")),
    CopyText: note(true),
    ReleaseJob: note(undefined),
    WarmOcrEngine: note(undefined),
    Reply: note(undefined),
  };
}

describe("finishingJob (PBT)", () => {
  it("performs the body up to where it ends, then releases and replies once, with what the body ended with", async () => {
    await fc.assert(
      fc.asyncProperty(fc.array(arbStep, { maxLength: 8 }), fc.string(), async (steps, text) => {
        const last: OcrResultResponse = { kind: "ok", text, copied: true, thumb: nothing() };
        const ops: OffscreenOp[] = [];
        const end = await interpret(
          finishingJob(jobId, bodyOf(steps, last)),
          recording(ops),
          undefined,
        );

        const endAt = steps.findIndex((step) => step.kind === "end");
        const before = endAt === -1 ? steps : steps.slice(0, endAt);
        const ended = steps[endAt];
        const response: OcrResultResponse =
          ended?.kind === "end" ? { kind: "error", error: ended.error } : last;

        expect(end).toEqual(just({ kind: "JobFinished", jobId }));
        expect(ops).toEqual([
          ...before.map((step) => ({
            kind: "CopyText",
            text: step.kind === "copy" ? step.text : "",
          })),
          { kind: "ReleaseJob", jobId },
          { kind: "Reply", callNo: jobCallNo(jobId), response },
        ]);
      }),
    );
  });
});
