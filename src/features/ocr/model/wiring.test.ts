import { describe, expect, it } from "vitest";
import { interpretAsync } from "../../../shared/api";
import { clampRatio, ok, subst, type AsyncHandler, nothing } from "../../../shared/model";
import type { OcrAnswers, OcrOp } from "./ops";
import { buildOcrPipelineProgram } from "./pipeline";
import { pipelineWire } from "./wiring";

describe("pipelineWire (Monad-of-Free-Monads wiring)", () => {
  it("fuses with the production pipelineWire: wired program and wired handler agree", async () => {
    const ocrHandler: AsyncHandler<OcrOp, OcrAnswers> = {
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
      YieldFrame: async () => undefined,
      CheckAbort: async () => undefined,
    };

    const abstractProg = buildOcrPipelineProgram("auto", 200, 100);
    const lhs = await interpretAsync(subst(pipelineWire, abstractProg), ocrHandler);
    const rhs = await interpretAsync(abstractProg, {
      DetectDarkBackground: ocrHandler.DetectDarkBackground,
      HasVisibleContent: ocrHandler.HasVisibleContent,
      EnsureVocab: ocrHandler.EnsureVocab,
      DetectLines: ocrHandler.DetectLines,
      RecognizeLine: (op) => interpretAsync(pipelineWire(op), ocrHandler),
      ReportProgress: ocrHandler.ReportProgress,
      YieldFrame: ocrHandler.YieldFrame,
      CheckAbort: ocrHandler.CheckAbort,
    });
    expect(lhs).toEqual(ok("融合則テスト"));
    expect(lhs).toEqual(rhs);
  });
});
