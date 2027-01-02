import {
  createWire,
  Effect,
  err,
  fromMaybe,
  just,
  nothing,
  ok,
  type Maybe,
  type Result,
} from "../../../shared/model";
import type { OcrStepFailure } from "../../../entities/ocr";
import { isBetterPrediction, isLowConfidence } from "../lib/parseq/decoder";
import {
  parseqPerform,
  type ParseqEffect,
  type ParseqSignature,
  type RecognizeLineSignature,
} from "./signature";
import type { DetectedBox, ParseqModelKey, ParseqPrediction } from "./types";

interface PrimaryResult {
  readonly prediction: ParseqPrediction;
  readonly modelKey: ParseqModelKey;
}

const DEFAULT_PAD = 2;
const WIDE_PAD = 5;

function lineAspectRatio(box: DetectedBox, isVertical: boolean): number {
  const length = isVertical ? box.h : box.w;
  const thickness = isVertical ? box.w : box.h;
  return length / Math.max(1, thickness);
}

function nextFallbackModel(modelKey: ParseqModelKey, aspect: number): Maybe<ParseqModelKey> {
  if (modelKey === "parseq30" && aspect >= 5) {
    return just("parseq50");
  }
  if (modelKey === "parseq50" && aspect >= 18) {
    return just("parseq100");
  }
  return nothing();
}

function runParseqStep(params: {
  readonly modelKey: ParseqModelKey;
  readonly box: DetectedBox;
  readonly isVertical: boolean;
  readonly pad: number;
  readonly invertDark: boolean;
  readonly normalizeContrast: boolean;
}): ParseqEffect<Result<ParseqPrediction, OcrStepFailure>> {
  return Effect.gen(function* () {
    yield* parseqPerform({ kind: "CheckAbort" });
    return yield* parseqPerform({ kind: "RunParseq", ...params });
  });
}

function okPrimary(
  prediction: ParseqPrediction,
  modelKey: ParseqModelKey,
): Result<PrimaryResult, OcrStepFailure> {
  return ok({ prediction, modelKey });
}

function modelForAspect(aspect: number): ParseqModelKey {
  if (aspect > 36) {
    return "parseq100";
  }
  return aspect > 13 ? "parseq50" : "parseq30";
}

/** A full-image box was not detected, so nothing predicts its length; its shape stands in. */
function firstModelFor(box: DetectedBox, aspect: number): ParseqModelKey {
  return fromMaybe(box.firstModel, modelForAspect(aspect));
}

function runPrimaryCascadeProgram(
  box: DetectedBox,
  isVertical: boolean,
  aspect: number,
  invertDark: boolean,
): ParseqEffect<Result<PrimaryResult, OcrStepFailure>> {
  const runModel = (
    modelKey: ParseqModelKey,
  ): ParseqEffect<Result<ParseqPrediction, OcrStepFailure>> =>
    runParseqStep({
      modelKey,
      box,
      isVertical,
      pad: DEFAULT_PAD,
      invertDark,
      normalizeContrast: false,
    });
  const first = firstModelFor(box, aspect);

  return Effect.gen(function* () {
    if (first === "parseq100") {
      const result = yield* runModel("parseq100");
      return result.ok ? okPrimary(result.value, "parseq100") : err(result.error);
    }

    if (first === "parseq50") {
      const result50 = yield* runModel("parseq50");
      if (!result50.ok) {
        return err(result50.error);
      }
      if (result50.value.charCount < 45) {
        return okPrimary(result50.value, "parseq50");
      }
      // 上位モデル取得失敗（オフライン等）は一次結果へ graceful degradation
      const result100 = yield* runModel("parseq100");
      return result100.ok
        ? okPrimary(result100.value, "parseq100")
        : okPrimary(result50.value, "parseq50");
    }

    const result30 = yield* runModel("parseq30");
    if (!result30.ok) {
      return err(result30.error);
    }
    if (result30.value.charCount < 22) {
      return okPrimary(result30.value, "parseq30");
    }
    const result50 = yield* runModel("parseq50");
    if (!result50.ok) {
      return okPrimary(result30.value, "parseq30");
    }
    if (result50.value.charCount < 45) {
      return okPrimary(result50.value, "parseq50");
    }
    const result100 = yield* runModel("parseq100");
    return result100.ok
      ? okPrimary(result100.value, "parseq100")
      : okPrimary(result50.value, "parseq50");
  });
}

interface WiderFallbackParams {
  readonly box: DetectedBox;
  readonly isVertical: boolean;
  readonly aspect: number;
  readonly invertDark: boolean;
  readonly modelKey: ParseqModelKey;
  readonly best: ParseqPrediction;
  readonly useNormalized: boolean;
}

function runWiderFallbackProgram(params: WiderFallbackParams): ParseqEffect<string> {
  const { box, isVertical, aspect, invertDark, modelKey, best, useNormalized } = params;
  return Effect.gen(function* () {
    const nextModel = nextFallbackModel(modelKey, aspect);
    if (nextModel.kind === "nothing") {
      return best.text;
    }
    const widerResult = yield* runParseqStep({
      modelKey: nextModel.value,
      box,
      isVertical,
      pad: DEFAULT_PAD,
      invertDark,
      normalizeContrast: useNormalized,
    });
    return widerResult.ok && isBetterPrediction(widerResult.value, best)
      ? widerResult.value.text
      : best.text;
  });
}

function runSelectiveTtaProgram(
  box: DetectedBox,
  isVertical: boolean,
  aspect: number,
  invertDark: boolean,
  primary: PrimaryResult,
): ParseqEffect<string> {
  return Effect.gen(function* () {
    // 選択的 TTA 1: 連続階調コントラスト正規化（失敗しても一次結果を保持）
    const contrastResult = yield* runParseqStep({
      modelKey: primary.modelKey,
      box,
      isVertical,
      pad: DEFAULT_PAD,
      invertDark,
      normalizeContrast: true,
    });
    const useNormalized =
      contrastResult.ok && isBetterPrediction(contrastResult.value, primary.prediction);
    const afterContrast = useNormalized ? contrastResult.value : primary.prediction;
    if (!isLowConfidence(afterContrast)) {
      return afterContrast.text;
    }

    // 選択的 TTA 2: 余白拡張クロップ（失敗しても直前最良結果を保持）
    const paddedResult = yield* runParseqStep({
      modelKey: primary.modelKey,
      box,
      isVertical,
      pad: WIDE_PAD,
      invertDark,
      normalizeContrast: useNormalized,
    });
    const afterPad =
      paddedResult.ok && isBetterPrediction(paddedResult.value, afterContrast)
        ? paddedResult.value
        : afterContrast;
    if (!isLowConfidence(afterPad)) {
      return afterPad.text;
    }

    // 選択的 TTA 3: 隣接上位幅モデルへフォールバック（オフライン取得失敗時は graceful degradation）
    return yield* runWiderFallbackProgram({
      box,
      isVertical,
      aspect,
      invertDark,
      modelKey: primary.modelKey,
      best: afterPad,
      useNormalized,
    });
  });
}

/** @visibleForTesting */
export function recognizeLineProgram(
  box: DetectedBox,
  isVertical: boolean,
  invertDark: boolean,
): ParseqEffect<Result<string, OcrStepFailure>> {
  const aspect = lineAspectRatio(box, isVertical);
  return Effect.gen(function* () {
    const primaryResult = yield* runPrimaryCascadeProgram(box, isVertical, aspect, invertDark);
    if (!primaryResult.ok) {
      return err(primaryResult.error);
    }
    if (!isLowConfidence(primaryResult.value.prediction)) {
      return ok(primaryResult.value.prediction.text);
    }
    return ok(
      yield* runSelectiveTtaProgram(box, isVertical, aspect, invertDark, primaryResult.value),
    );
  });
}

/** RecognizeLineOp を、ParseqOp だけを使うプログラムへ配線する */
export const lineRecognitionWire = createWire<RecognizeLineSignature, ParseqSignature>({
  RecognizeLine: (op) => recognizeLineProgram(op.box, op.isVertical, op.invertDark),
});
