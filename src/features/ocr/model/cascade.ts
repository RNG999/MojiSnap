import {
  createWire,
  err,
  flatMap,
  just,
  maybe,
  nothing,
  ok,
  pure,
  type Maybe,
  type Result,
} from "../../../shared/model";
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
}): ParseqEffect<Result<ParseqPrediction, string>> {
  return flatMap(parseqPerform({ kind: "CheckAbort" }), () =>
    parseqPerform({ kind: "RunParseq", ...params }),
  );
}

function okPrimary(
  prediction: ParseqPrediction,
  modelKey: ParseqModelKey,
): ParseqEffect<Result<PrimaryResult, string>> {
  return pure(ok({ prediction, modelKey }));
}

function runPrimaryCascadeProgram(
  box: DetectedBox,
  isVertical: boolean,
  aspect: number,
  invertDark: boolean,
): ParseqEffect<Result<PrimaryResult, string>> {
  const runModel = (modelKey: ParseqModelKey): ParseqEffect<Result<ParseqPrediction, string>> =>
    runParseqStep({
      modelKey,
      box,
      isVertical,
      pad: DEFAULT_PAD,
      invertDark,
      normalizeContrast: false,
    });

  if (aspect > 36) {
    return flatMap(runModel("parseq100"), (result) =>
      result.ok ? okPrimary(result.value, "parseq100") : pure(err(result.error)),
    );
  }

  if (aspect > 13) {
    return flatMap(runModel("parseq50"), (result50) => {
      if (!result50.ok) {
        return pure(err(result50.error));
      }
      if (result50.value.charCount < 45) {
        return okPrimary(result50.value, "parseq50");
      }
      // 上位モデル取得失敗（オフライン等）は一次結果へ graceful degradation
      return flatMap(runModel("parseq100"), (result100) =>
        result100.ok
          ? okPrimary(result100.value, "parseq100")
          : okPrimary(result50.value, "parseq50"),
      );
    });
  }

  return flatMap(runModel("parseq30"), (result30) => {
    if (!result30.ok) {
      return pure(err(result30.error));
    }
    if (result30.value.charCount < 22) {
      return okPrimary(result30.value, "parseq30");
    }
    return flatMap(runModel("parseq50"), (result50) => {
      if (!result50.ok) {
        return okPrimary(result30.value, "parseq30");
      }
      if (result50.value.charCount < 45) {
        return okPrimary(result50.value, "parseq50");
      }
      return flatMap(runModel("parseq100"), (result100) =>
        result100.ok
          ? okPrimary(result100.value, "parseq100")
          : okPrimary(result50.value, "parseq50"),
      );
    });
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
  return maybe(
    pure(best.text),
    (nextModel) =>
      flatMap(
        runParseqStep({
          modelKey: nextModel,
          box,
          isVertical,
          pad: DEFAULT_PAD,
          invertDark,
          normalizeContrast: useNormalized,
        }),
        (widerResult) =>
          pure(
            widerResult.ok && isBetterPrediction(widerResult.value, best)
              ? widerResult.value.text
              : best.text,
          ),
      ),
    nextFallbackModel(modelKey, aspect),
  );
}

function runSelectiveTtaProgram(
  box: DetectedBox,
  isVertical: boolean,
  aspect: number,
  invertDark: boolean,
  primary: PrimaryResult,
): ParseqEffect<string> {
  // 選択的 TTA 1: 連続階調コントラスト正規化（失敗しても一次結果を保持）
  return flatMap(
    runParseqStep({
      modelKey: primary.modelKey,
      box,
      isVertical,
      pad: DEFAULT_PAD,
      invertDark,
      normalizeContrast: true,
    }),
    (contrastResult) => {
      const useNormalized =
        contrastResult.ok && isBetterPrediction(contrastResult.value, primary.prediction);
      const afterContrast = useNormalized ? contrastResult.value : primary.prediction;
      if (!isLowConfidence(afterContrast)) {
        return pure(afterContrast.text);
      }

      // 選択的 TTA 2: 余白拡張クロップ（失敗しても直前最良結果を保持）
      return flatMap(
        runParseqStep({
          modelKey: primary.modelKey,
          box,
          isVertical,
          pad: WIDE_PAD,
          invertDark,
          normalizeContrast: useNormalized,
        }),
        (paddedResult) => {
          const afterPad =
            paddedResult.ok && isBetterPrediction(paddedResult.value, afterContrast)
              ? paddedResult.value
              : afterContrast;
          if (!isLowConfidence(afterPad)) {
            return pure(afterPad.text);
          }

          // 選択的 TTA 3: 隣接上位幅モデルへフォールバック（オフライン取得失敗時は graceful degradation）
          return runWiderFallbackProgram({
            box,
            isVertical,
            aspect,
            invertDark,
            modelKey: primary.modelKey,
            best: afterPad,
            useNormalized,
          });
        },
      );
    },
  );
}

/** @visibleForTesting */
export function recognizeLineProgram(
  box: DetectedBox,
  isVertical: boolean,
  invertDark: boolean,
): ParseqEffect<Result<string, string>> {
  const aspect = lineAspectRatio(box, isVertical);
  return flatMap(runPrimaryCascadeProgram(box, isVertical, aspect, invertDark), (primaryResult) => {
    if (!primaryResult.ok) {
      return pure(err(primaryResult.error));
    }
    if (!isLowConfidence(primaryResult.value.prediction)) {
      return pure(ok(primaryResult.value.prediction.text));
    }
    return flatMap(
      runSelectiveTtaProgram(box, isVertical, aspect, invertDark, primaryResult.value),
      (text) => pure(ok(text)),
    );
  });
}

/** RecognizeLineOp を、ParseqOp だけを使うプログラムへ配線する */
export const lineRecognitionWire = createWire<RecognizeLineSignature, ParseqSignature>({
  RecognizeLine: (op) => recognizeLineProgram(op.box, op.isVertical, op.invertDark),
});
