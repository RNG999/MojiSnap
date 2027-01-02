import type { OcrFailure, OcrStepFailure } from "../../../entities/ocr";
import { describe, expect, it } from "vitest";
import { interpret } from "../../../shared/api";
import {
  clampRatio,
  err,
  ok,
  substFree,
  type AsyncHandler,
  type Result,
  nothing,
} from "../../../shared/model";
import type { OcrSignature } from "./signature";
import { buildOcrPipelineProgram } from "./pipeline";
import { abortsAsFailure, pipelineWire } from "./wiring";

const NO_DEADLINE = Number.POSITIVE_INFINITY;

/** A failure as the line's own: these runs are never cancelled and never late. */
function asLineResult(end: Result<string, OcrFailure>): Result<string, OcrStepFailure> {
  if (end.ok) {
    return end;
  }
  const failure = end.error;
  return failure.kind === "failed" || failure.kind === "assetUnavailable"
    ? err(failure)
    : err({ kind: "failed", message: failure.kind });
}

describe("pipelineWire (Monad-of-Free-Monads wiring)", () => {
  it("fuses with the production pipelineWire: wired program and wired handler agree", async () => {
    const ocrHandler: AsyncHandler<OcrSignature> = {
      DetectDarkBackground: async () => false,
      HasVisibleContent: async () => true,
      EnsureVocab: async () => ok(undefined),
      DetectLines: async () =>
        ok([
          {
            x1: 0,
            y1: 0,
            x2: 120,
            y2: 20,
            w: 120,
            h: 20,
            cx: 60,
            cy: 10,
            score: 0.95,
            className: nothing(),
            firstModel: nothing(),
          },
        ]),
      RunParseq: async () =>
        ok({
          text: "融合則テスト",
          geoMeanProb: clampRatio(0.97),
          minProb: clampRatio(0.93),
          charCount: 6,
        }),
      ReportProgress: async () => undefined,
      YieldToEventLoop: async () => undefined,
      ReadCancelled: async () => false,
      ReadNow: async () => 0,
    };

    const abstractProg = buildOcrPipelineProgram("auto", 200, 100);
    const lhs = await interpret(
      abortsAsFailure(substFree(pipelineWire(NO_DEADLINE), abstractProg)),
      ocrHandler,
      undefined,
    );
    const rhs = await interpret(
      abstractProg,
      {
        DetectDarkBackground: ocrHandler.DetectDarkBackground,
        HasVisibleContent: ocrHandler.HasVisibleContent,
        EnsureVocab: ocrHandler.EnsureVocab,
        DetectLines: ocrHandler.DetectLines,
        RecognizeLine: (op) =>
          interpret(abortsAsFailure(pipelineWire(NO_DEADLINE)(op)), ocrHandler, undefined).then(
            asLineResult,
          ),
        ReportProgress: ocrHandler.ReportProgress,
        YieldToEventLoop: ocrHandler.YieldToEventLoop,
        AbortPoint: async () => undefined,
      },
      undefined,
    );
    expect(lhs).toEqual(ok("融合則テスト"));
    expect(asLineResult(lhs)).toEqual(rhs);
  });
});
