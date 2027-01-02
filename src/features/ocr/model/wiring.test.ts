import { describe, expect, it } from "vitest";
import { interpret } from "../../../shared/api";
import { clampRatio, ok, substFree, type AsyncHandler, nothing } from "../../../shared/model";
import type { OcrSignature } from "./signature";
import { buildOcrPipelineProgram } from "./pipeline";
import { abortsAsError, pipelineWire } from "./wiring";

const NO_DEADLINE = Number.POSITIVE_INFINITY;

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
      YieldFrame: async () => undefined,
      ReadCancelled: async () => false,
      ReadNow: async () => 0,
    };

    const abstractProg = buildOcrPipelineProgram("auto", 200, 100);
    const lhs = await interpret(
      abortsAsError(substFree(pipelineWire(NO_DEADLINE), abstractProg)),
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
          interpret(abortsAsError(pipelineWire(NO_DEADLINE)(op)), ocrHandler, undefined),
        ReportProgress: ocrHandler.ReportProgress,
        YieldFrame: ocrHandler.YieldFrame,
        CheckAbort: async () => undefined,
      },
      undefined,
    );
    expect(lhs).toEqual(ok("融合則テスト"));
    expect(lhs).toEqual(rhs);
  });
});
