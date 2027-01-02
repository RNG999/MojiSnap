import type { OcrFailure, OcrStepFailure } from "../../../entities/ocr";
import * as fc from "fast-check";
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
import type { WritingMode } from "../../../entities/ocr";
import type { OcrSignature, PipelineSignature } from "./signature";
import { buildOcrPipelineProgram } from "./pipeline";
import type { DetectedBox, ParseqPrediction } from "./types";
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

interface Scenario {
  readonly writingMode: WritingMode;
  readonly width: number;
  readonly height: number;
  readonly isDark: boolean;
  readonly hasContent: boolean;
  readonly vocabOk: boolean;
  readonly detectOk: boolean;
  readonly boxes: readonly DetectedBox[];
  readonly predictions: readonly Result<ParseqPrediction, OcrStepFailure>[];
}

const arbWritingMode: fc.Arbitrary<WritingMode> = fc.constantFrom("auto", "v", "h");

const arbBox: fc.Arbitrary<DetectedBox> = fc
  .record({
    x1: fc.integer({ min: 0, max: 400 }),
    y1: fc.integer({ min: 0, max: 400 }),
    w: fc.integer({ min: 8, max: 200 }),
    h: fc.integer({ min: 8, max: 200 }),
    score: fc.double({ min: 0.2, max: 1, noNaN: true }),
  })
  .map(({ x1, y1, w, h, score }) => ({
    x1,
    y1,
    x2: x1 + w,
    y2: y1 + h,
    w,
    h,
    cx: x1 + w / 2,
    cy: y1 + h / 2,
    score,
    className: nothing(),
    firstModel: nothing(),
  }));

const arbPrediction: fc.Arbitrary<Result<ParseqPrediction, OcrStepFailure>> = fc.oneof(
  fc
    .record({
      text: fc.constantFrom("", "あいう", "縦書", "OCR123"),
      geo: fc.double({ min: 0.1, max: 1, noNaN: true }),
      min: fc.double({ min: 0.1, max: 1, noNaN: true }),
    })
    .map(({ text, geo, min }) =>
      ok<ParseqPrediction, OcrStepFailure>({
        text,
        geoMeanProb: clampRatio(geo),
        minProb: clampRatio(Math.min(geo, min)),
        charCount: text.length,
      }),
    ),
  fc.constant<Result<ParseqPrediction, OcrStepFailure>>(
    err({ kind: "failed", message: "parseq-err" }),
  ),
  fc.constant<Result<ParseqPrediction, OcrStepFailure>>(
    err({ kind: "assetUnavailable", file: "parseq.onnx", reason: "fetchTimedOut" }),
  ),
);

const arbScenario: fc.Arbitrary<Scenario> = fc.record({
  writingMode: arbWritingMode,
  width: fc.integer({ min: 60, max: 1000 }),
  height: fc.integer({ min: 60, max: 1000 }),
  isDark: fc.boolean(),
  hasContent: fc.boolean(),
  vocabOk: fc.boolean(),
  detectOk: fc.boolean(),
  boxes: fc.array(arbBox, { maxLength: 6 }),
  predictions: fc.array(arbPrediction, { minLength: 1, maxLength: 8 }),
});

function createTracedOcrHandler(scenario: Scenario): {
  readonly handler: AsyncHandler<OcrSignature>;
  readonly trace: string[];
  readonly contractViolations: string[];
} {
  const trace: string[] = [];
  const contractViolations: string[] = [];
  const state = {
    callIndex: 0,
    vocabReady: false,
    linesDetected: false,
    visibleCheckedFalse: false,
    lastProgress: -1,
  };

  const recordProgress = (progress: number): void => {
    if (progress < 0 || progress > 1) {
      contractViolations.push(`progress out of range: ${String(progress)}`);
    }
    if (progress < state.lastProgress) {
      contractViolations.push(
        `progress not monotonic: ${String(progress)} < ${String(state.lastProgress)}`,
      );
    }
    state.lastProgress = progress;
  };

  const handler: AsyncHandler<OcrSignature> = {
    DetectDarkBackground: async () => {
      trace.push("DetectDarkBackground");
      return scenario.isDark;
    },
    HasVisibleContent: async () => {
      trace.push("HasVisibleContent");
      if (!scenario.hasContent) {
        state.visibleCheckedFalse = true;
      }
      return scenario.hasContent;
    },
    EnsureVocab: async () => {
      trace.push("EnsureVocab");
      if (scenario.vocabOk) {
        state.vocabReady = true;
        return ok(undefined);
      }
      return err({ kind: "failed", message: "vocab-failed" });
    },
    DetectLines: async (op) => {
      trace.push(`DetectLines:${String(op.invertDark)}`);
      if (!state.vocabReady) {
        contractViolations.push("DetectLines called before EnsureVocab succeeded");
      }
      if (scenario.detectOk) {
        state.linesDetected = true;
        return ok(scenario.boxes);
      }
      return err({ kind: "failed", message: "detect-failed" });
    },
    RunParseq: async (op) => {
      trace.push(`RunParseq:${op.modelKey}:${String(op.pad)}:${String(op.normalizeContrast)}`);
      if (!state.vocabReady || !state.linesDetected) {
        contractViolations.push("RunParseq called before EnsureVocab & DetectLines succeeded");
      }
      if (state.visibleCheckedFalse) {
        contractViolations.push("RunParseq called after HasVisibleContent returned false");
      }
      const index = state.callIndex % scenario.predictions.length;
      state.callIndex += 1;
      return scenario.predictions[index] ?? err({ kind: "failed", message: "no-pred" });
    },
    ReportProgress: async (op) => {
      trace.push(`ReportProgress:${op.progress.toFixed(4)}`);
      recordProgress(op.progress);
    },
    YieldToEventLoop: async () => {
      trace.push("YieldToEventLoop");
    },
    ReadCancelled: async () => {
      trace.push("AbortPoint");
      return false;
    },
    ReadNow: async () => 0,
  };

  return { handler, trace, contractViolations };
}

function composePipelineHandler(
  ocrHandler: AsyncHandler<OcrSignature>,
): AsyncHandler<PipelineSignature> {
  return {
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
    AbortPoint: async () => {
      await ocrHandler.ReadCancelled({ kind: "ReadCancelled" }, undefined);
    },
  };
}

describe("pipelineWire fusion law & EffSpec contract PBT", () => {
  it("fuses for arbitrary scenarios (same result, same trace) and keeps the OcrOp contract", async () => {
    await fc.assert(
      fc.asyncProperty(arbScenario, async (scenario) => {
        const prog = buildOcrPipelineProgram(scenario.writingMode, scenario.width, scenario.height);

        const left = createTracedOcrHandler(scenario);
        const right = createTracedOcrHandler(scenario);

        const lhs = await interpret(
          abortsAsFailure(substFree(pipelineWire(NO_DEADLINE), prog)),
          left.handler,
          undefined,
        );
        const rhs = await interpret(prog, composePipelineHandler(right.handler), undefined);

        expect(asLineResult(lhs)).toEqual(rhs);
        expect(left.trace).toEqual(right.trace);
        expect(left.contractViolations).toEqual([]);
        expect(right.contractViolations).toEqual([]);
      }),
      { numRuns: 80 },
    );
  });
});
