import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { jobCallNo } from "../../../entities/messaging";
import type { AssetFailureReason, OcrFailure } from "../../../entities/ocr";
import { interpret } from "../../../shared/api";
import {
  asJobId,
  err,
  isNonEmptyRect,
  just,
  nothing,
  ok,
  type AsyncHandler,
  type Maybe,
  type Result,
  type SafeImageDataUrl,
} from "../../../shared/model";
import type { OffscreenCmd } from "./cmd";
import { offscreenCmdProgram } from "./program";
import type { OffscreenOp, OffscreenSignature } from "./signature";

const jobId = asJobId("job-1");
const rect = { x: 0, y: 0, width: 10, height: 10 };

/** What the handlers give one run of a job: each read of the cancel mark, and each step's outcome. */
interface Script {
  readonly cancelled: readonly boolean[];
  readonly cropped: Result<Maybe<SafeImageDataUrl>, string>;
  readonly recognized: Result<string, OcrFailure>;
  readonly copied: boolean;
}

const arbFailure: fc.Arbitrary<OcrFailure> = fc.oneof(
  fc.constant<OcrFailure>({ kind: "cancelled" }),
  fc.constant<OcrFailure>({ kind: "timedOut" }),
  fc.string().map((message): OcrFailure => ({ kind: "failed", message })),
  fc
    .constantFrom<AssetFailureReason>("fetchTimedOut", "hashMismatch", "fetchFailed")
    .map((reason): OcrFailure => ({ kind: "assetUnavailable", file: "deim.onnx", reason })),
);

const arbScript: fc.Arbitrary<Script> = fc.record({
  cancelled: fc.array(fc.boolean(), { maxLength: 3 }),
  cropped: fc.oneof(
    fc.constant(ok(nothing())),
    fc.string().map((error) => err(error)),
  ),
  recognized: fc.oneof(
    fc.string().map((text) => ok(text)),
    arbFailure.map((why) => err(why)),
  ),
  copied: fc.boolean(),
});

function scripted(script: Script, ops: OffscreenOp[]): AsyncHandler<OffscreenSignature> {
  const reads = { cancelled: 0 };
  const note =
    <T>(outcome: T) =>
    (op: OffscreenOp) => {
      ops.push(op);
      return outcome;
    };
  return {
    "ocr:progress": note(undefined),
    ReadJobCancelled: () => {
      reads.cancelled += 1;
      return script.cancelled[reads.cancelled - 1] ?? false;
    },
    CancelJob: note(undefined),
    CropImage: note(script.cropped),
    RecognizeText: note(script.recognized),
    CopyText: note(script.copied),
    ReleaseJob: note(undefined),
    WarmOcrEngine: note(undefined),
    Reply: note(undefined),
  };
}

function runCmd(): OffscreenCmd {
  if (!isNonEmptyRect(rect)) {
    throw new Error("the sample rect must have an area");
  }
  return {
    kind: "RunOcrJob",
    request: {
      jobId,
      tabId: 4,
      dataUrl: "data:image/png;base64,AA==",
      rect,
      scale: { kind: "viewport", size: { width: 800, height: 600 } },
      writingMode: "auto",
    },
  };
}

describe("offscreenCmdProgram (PBT)", () => {
  it("releases the job and replies once, last, and ends the job, wherever its body ends", async () => {
    await fc.assert(
      fc.asyncProperty(arbScript, async (script) => {
        const ops: OffscreenOp[] = [];
        const end = await interpret(
          offscreenCmdProgram(runCmd()),
          scripted(script, ops),
          undefined,
        );
        const kinds = ops.map((op) => op.kind);
        const [release, reply] = ops.slice(-2);

        expect(end).toEqual(just({ kind: "JobFinished", jobId }));
        expect(release).toEqual({ kind: "ReleaseJob", jobId });
        expect(reply).toMatchObject({ kind: "Reply", callNo: jobCallNo(jobId) });
        expect(kinds.filter((kind) => kind === "ReleaseJob")).toHaveLength(1);
        expect(kinds.filter((kind) => kind === "Reply")).toHaveLength(1);
      }),
    );
  });

  it("replies cancelled exactly when a read of the mark, or the recognition, said so before any other end", async () => {
    await fc.assert(
      fc.asyncProperty(arbScript, async (script) => {
        const ops: OffscreenOp[] = [];
        await interpret(offscreenCmdProgram(runCmd()), scripted(script, ops), undefined);
        const [first = false, second = false, third = false] = script.cancelled;
        const recognitionCancelled =
          !script.recognized.ok && script.recognized.error.kind === "cancelled";
        const cancelled = first || second || (script.cropped.ok && (third || recognitionCancelled));
        expect(ops.at(-1)).toMatchObject({
          response: cancelled
            ? { kind: "cancelled" }
            : { kind: expect.not.stringMatching("cancelled") },
        });
      }),
    );
  });
});
