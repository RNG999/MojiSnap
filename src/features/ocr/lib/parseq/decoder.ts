import { clampRatio, ZERO_RATIO } from "../../../../shared/model";
import type { ParseqPrediction } from "../../model/types";

const LOW_CONF_GEO_MEAN = 0.86;
const LOW_CONF_MIN_PROB = 0.58;
const TTA_IMPROVE_MARGIN = 0.015;

function findArgmax(
  logits: Float32Array,
  offset: number,
  vocabSize: number,
): { readonly bestIndex: number; readonly bestVal: number } {
  let bestIndex = 0;
  let bestVal = logits[offset] ?? -Infinity;
  for (let v = 1; v < vocabSize; v++) {
    const val = logits[offset + v] ?? -Infinity;
    if (val > bestVal) {
      bestVal = val;
      bestIndex = v;
    }
  }
  return { bestIndex, bestVal };
}

function computeSoftmaxSumExp(
  logits: Float32Array,
  offset: number,
  vocabSize: number,
  maxLogit: number,
): number {
  let sumExp = 0;
  for (let v = 0; v < vocabSize; v++) {
    sumExp += Math.exp((logits[offset + v] ?? -Infinity) - maxLogit);
  }
  return sumExp;
}

export function decodeParseqLogits(
  logits: Float32Array,
  seqLen: number,
  vocabSize: number,
  charset: readonly string[],
): ParseqPrediction {
  const chars: string[] = [];
  let logProbSum = 0;
  let minProb = 1;

  for (let t = 0; t < seqLen; t++) {
    const offset = t * vocabSize;
    const { bestIndex, bestVal } = findArgmax(logits, offset, vocabSize);
    if (bestIndex === 0) {
      break;
    }

    const ch = charset[bestIndex - 1];
    if (ch === undefined) {
      continue;
    }

    const sumExp = computeSoftmaxSumExp(logits, offset, vocabSize, bestVal);
    const prob = 1 / sumExp;
    logProbSum += -Math.log(sumExp);
    if (prob < minProb) {
      minProb = prob;
    }
    chars.push(ch);
  }

  const text = chars.join("").trim();
  const charCount = chars.length;
  if (charCount === 0 || !text) {
    return { text: "", geoMeanProb: ZERO_RATIO, minProb: ZERO_RATIO, charCount: 0 };
  }
  return {
    text,
    geoMeanProb: clampRatio(Math.exp(logProbSum / charCount)),
    minProb: clampRatio(minProb),
    charCount,
  };
}

export function isLowConfidence(pred: ParseqPrediction): boolean {
  return (
    pred.charCount === 0 || pred.geoMeanProb < LOW_CONF_GEO_MEAN || pred.minProb < LOW_CONF_MIN_PROB
  );
}

function predictionScore(pred: ParseqPrediction): number {
  return pred.geoMeanProb * 0.7 + pred.minProb * 0.3;
}

export function isBetterPrediction(
  candidate: ParseqPrediction,
  current: ParseqPrediction,
): boolean {
  if (candidate.charCount === 0) {
    return false;
  }
  if (current.charCount === 0) {
    return true;
  }
  return predictionScore(candidate) > predictionScore(current) + TTA_IMPROVE_MARGIN;
}
