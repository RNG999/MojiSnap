import {
  err,
  flatMap,
  just,
  maybe,
  nothing,
  ok,
  pure,
  type Maybe,
  type Result,
  type Wire,
} from "../../../shared/model";
import { isBetterPrediction, isLowConfidence } from "../lib/parseq/decoder";
import {
  parseqPerform,
  type ParseqAnswers,
  type ParseqEffect,
  type ParseqOp,
  type RecognizeLineOp,
} from "./ops";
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
    return flatMap(runModel("parseq100"), (res) =>
      res.ok ? okPrimary(res.value, "parseq100") : pure(err(res.error)),
    );
  }

  if (aspect > 13) {
    return flatMap(runModel("parseq50"), (res50) => {
      if (!res50.ok) {
        return pure(err(res50.error));
      }
      if (res50.value.charCount < 45) {
        return okPrimary(res50.value, "parseq50");
      }
      // 上位モデル取得失敗（オフライン等）は一次結果へ graceful degradation
      return flatMap(runModel("parseq100"), (res100) =>
        res100.ok ? okPrimary(res100.value, "parseq100") : okPrimary(res50.value, "parseq50"),
      );
    });
  }

  return flatMap(runModel("parseq30"), (res30) => {
    if (!res30.ok) {
      return pure(err(res30.error));
    }
    if (res30.value.charCount < 22) {
      return okPrimary(res30.value, "parseq30");
    }
    return flatMap(runModel("parseq50"), (res50) => {
      if (!res50.ok) {
        return okPrimary(res30.value, "parseq30");
      }
      if (res50.value.charCount < 45) {
        return okPrimary(res50.value, "parseq50");
      }
      return flatMap(runModel("parseq100"), (res100) =>
        res100.ok ? okPrimary(res100.value, "parseq100") : okPrimary(res50.value, "parseq50"),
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
        (widerRes) =>
          pure(
            widerRes.ok && isBetterPrediction(widerRes.value, best)
              ? widerRes.value.text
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
    (contrastRes) => {
      const useNormalized =
        contrastRes.ok && isBetterPrediction(contrastRes.value, primary.prediction);
      const afterContrast = useNormalized ? contrastRes.value : primary.prediction;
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
        (paddedRes) => {
          const afterPad =
            paddedRes.ok && isBetterPrediction(paddedRes.value, afterContrast)
              ? paddedRes.value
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
  return flatMap(runPrimaryCascadeProgram(box, isVertical, aspect, invertDark), (primaryRes) => {
    if (!primaryRes.ok) {
      return pure(err(primaryRes.error));
    }
    if (!isLowConfidence(primaryRes.value.prediction)) {
      return pure(ok(primaryRes.value.prediction.text));
    }
    return flatMap(
      runSelectiveTtaProgram(box, isVertical, aspect, invertDark, primaryRes.value),
      (text) => pure(ok(text)),
    );
  });
}

/** 抽象エフェクト RecognizeLineOp を最小権限の ParseqOp 上のプログラムへ配線する Kleisli 射 */
export const lineRecognitionWire: Wire<
  RecognizeLineOp,
  { readonly RecognizeLine: Result<string, string> },
  ParseqOp,
  ParseqAnswers
> = (op) => recognizeLineProgram(op.box, op.isVertical, op.invertDark);
