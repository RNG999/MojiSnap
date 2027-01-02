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

/** What a model read in a line, and which model it was. */
interface ModelPrediction {
  readonly prediction: ParseqPrediction;
  readonly modelKey: ParseqModelKey;
}

const DEFAULT_PAD = 2;
/** The margin of a crop that is read again because the usual one may have cut the text. */
const LOOSE_PAD = 5;

function lineAspectRatio(box: DetectedBox, isVertical: boolean): number {
  const length = isVertical ? box.h : box.w;
  const thickness = isVertical ? box.w : box.h;
  return length / Math.max(1, thickness);
}

/** The model with the next longer input, when the line is long enough for it to help. */
function modelForLongerLineAfter(modelKey: ParseqModelKey, aspect: number): Maybe<ParseqModelKey> {
  if (modelKey === "parseq30" && aspect >= 5) {
    return just("parseq50");
  }
  if (modelKey === "parseq50" && aspect >= 18) {
    return just("parseq100");
  }
  return nothing();
}

function predictLine(params: {
  readonly modelKey: ParseqModelKey;
  readonly box: DetectedBox;
  readonly isVertical: boolean;
  readonly pad: number;
  readonly invertDark: boolean;
  readonly normalizeContrast: boolean;
}): ParseqEffect<Result<ParseqPrediction, OcrStepFailure>> {
  return Effect.gen(function* () {
    yield* parseqPerform({ kind: "AbortPoint" });
    return yield* parseqPerform({ kind: "RunParseq", ...params });
  });
}

function predictedBy(
  prediction: ParseqPrediction,
  modelKey: ParseqModelKey,
): Result<ModelPrediction, OcrStepFailure> {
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

/**
 * The cascade of NDLOCR-Lite: reads the line with the model of its length, and again with the
 * next longer one while the text fills the input.
 */
function predictByCascade(
  box: DetectedBox,
  isVertical: boolean,
  aspect: number,
  invertDark: boolean,
): ParseqEffect<Result<ModelPrediction, OcrStepFailure>> {
  const runModel = (
    modelKey: ParseqModelKey,
  ): ParseqEffect<Result<ParseqPrediction, OcrStepFailure>> =>
    predictLine({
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
      return result.ok ? predictedBy(result.value, "parseq100") : err(result.error);
    }

    if (first === "parseq50") {
      const result50 = yield* runModel("parseq50");
      if (!result50.ok) {
        return err(result50.error);
      }
      if (result50.value.charCount < 45) {
        return predictedBy(result50.value, "parseq50");
      }
      // 上位モデル取得失敗（オフライン等）は一次結果へ graceful degradation
      const result100 = yield* runModel("parseq100");
      return result100.ok
        ? predictedBy(result100.value, "parseq100")
        : predictedBy(result50.value, "parseq50");
    }

    const result30 = yield* runModel("parseq30");
    if (!result30.ok) {
      return err(result30.error);
    }
    if (result30.value.charCount < 22) {
      return predictedBy(result30.value, "parseq30");
    }
    const result50 = yield* runModel("parseq50");
    if (!result50.ok) {
      return predictedBy(result30.value, "parseq30");
    }
    if (result50.value.charCount < 45) {
      return predictedBy(result50.value, "parseq50");
    }
    const result100 = yield* runModel("parseq100");
    return result100.ok
      ? predictedBy(result100.value, "parseq100")
      : predictedBy(result50.value, "parseq50");
  });
}

interface LongerLineRereadParams {
  readonly box: DetectedBox;
  readonly isVertical: boolean;
  readonly aspect: number;
  readonly invertDark: boolean;
  readonly modelKey: ParseqModelKey;
  readonly bestSoFar: ParseqPrediction;
  readonly normalizeContrast: boolean;
}

/** The text of the better of the best so far and one reading by the model for longer lines. */
function rereadForLongerLine(params: LongerLineRereadParams): ParseqEffect<string> {
  const { box, isVertical, aspect, invertDark, modelKey, bestSoFar, normalizeContrast } = params;
  return Effect.gen(function* () {
    const longerModel = modelForLongerLineAfter(modelKey, aspect);
    if (longerModel.kind === "nothing") {
      return bestSoFar.text;
    }
    const longerResult = yield* predictLine({
      modelKey: longerModel.value,
      box,
      isVertical,
      pad: DEFAULT_PAD,
      invertDark,
      normalizeContrast,
    });
    return longerResult.ok && isBetterPrediction(longerResult.value, bestSoFar)
      ? longerResult.value.text
      : bestSoFar.text;
  });
}

/**
 * Reads again in up to three other ways while the best reading is of low confidence, and gives the
 * text of the best one; a reading that fails changes nothing.
 */
function rereadWhileUnsure(
  box: DetectedBox,
  isVertical: boolean,
  aspect: number,
  invertDark: boolean,
  cascaded: ModelPrediction,
): ParseqEffect<string> {
  return Effect.gen(function* () {
    // 1: コントラストを正規化して読み直す
    const contrastResult = yield* predictLine({
      modelKey: cascaded.modelKey,
      box,
      isVertical,
      pad: DEFAULT_PAD,
      invertDark,
      normalizeContrast: true,
    });
    const normalizeContrast =
      contrastResult.ok && isBetterPrediction(contrastResult.value, cascaded.prediction);
    const afterContrast = normalizeContrast ? contrastResult.value : cascaded.prediction;
    if (!isLowConfidence(afterContrast)) {
      return afterContrast.text;
    }

    // 2: 余白を広げて切り出し、読み直す
    const paddedResult = yield* predictLine({
      modelKey: cascaded.modelKey,
      box,
      isVertical,
      pad: LOOSE_PAD,
      invertDark,
      normalizeContrast,
    });
    const afterPad =
      paddedResult.ok && isBetterPrediction(paddedResult.value, afterContrast)
        ? paddedResult.value
        : afterContrast;
    if (!isLowConfidence(afterPad)) {
      return afterPad.text;
    }

    // 3: 1 段長い行向けのモデルで読み直す
    return yield* rereadForLongerLine({
      box,
      isVertical,
      aspect,
      invertDark,
      modelKey: cascaded.modelKey,
      bestSoFar: afterPad,
      normalizeContrast,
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
    const cascaded = yield* predictByCascade(box, isVertical, aspect, invertDark);
    if (!cascaded.ok) {
      return err(cascaded.error);
    }
    if (!isLowConfidence(cascaded.value.prediction)) {
      return ok(cascaded.value.prediction.text);
    }
    return ok(yield* rereadWhileUnsure(box, isVertical, aspect, invertDark, cascaded.value));
  });
}

/** RecognizeLineOp を、ParseqOp だけを使うプログラムへ配線する */
export const lineRecognitionWire = createWire<RecognizeLineSignature, ParseqSignature>({
  RecognizeLine: (op) => recognizeLineProgram(op.box, op.isVertical, op.invertDark),
});
