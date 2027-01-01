import { describe, expect, it } from "vitest";
import { clampRatio, ZERO_RATIO } from "../../../../shared/model";
import { decodeParseqLogits, isBetterPrediction, isLowConfidence } from "./decoder";

describe("parseq-decoder", () => {
  it("decodes argmax characters until EOS, skips out-of-range indices, and computes probabilities", () => {
    // Step 0: index 1 ('A') wins strongly; Step 1: index 2 ('B') has moderate confidence (~0.5); Step 2: EOS (index 0)
    const logits = new Float32Array([
      -5,
      10,
      -5,
      -5, // step 0 -> 'A', prob ~ 1
      0,
      0,
      Math.log(3),
      0, // step 1 -> 'B', sumExp = 1 + 1 + 1/3 + 1/3 + 1/3 = 2 -> prob = 0.5
      10,
      -5,
      -5,
      -5, // step 2 -> EOS
    ]);
    const pred = decodeParseqLogits(logits, 3, 4, ["A", "B", "C"]);
    expect(pred.text).toBe("AB");
    expect(pred.charCount).toBe(2);
    expect(pred.minProb).toBeCloseTo(0.5, 4);
    expect(pred.geoMeanProb).toBeCloseTo(Math.sqrt(0.5), 2);

    // Immediate EOS or whitespace-only returns empty zero prediction
    const eosFirst = new Float32Array([10, -5, -5]);
    expect(decodeParseqLogits(eosFirst, 1, 3, ["A", "B"])).toEqual({
      text: "",
      geoMeanProb: ZERO_RATIO,
      minProb: ZERO_RATIO,
      charCount: 0,
    });

    const whitespaceOnly = new Float32Array([-5, 10, -5]);
    expect(decodeParseqLogits(whitespaceOnly, 1, 3, [" ", "B"])).toEqual({
      text: "",
      geoMeanProb: ZERO_RATIO,
      minProb: ZERO_RATIO,
      charCount: 0,
    });

    // Out-of-range vocab index is skipped cleanly
    const oob = new Float32Array([-5, -5, -5, 10, -5, 10, -5, -5]);
    const predOob = decodeParseqLogits(oob, 2, 4, ["A"]);
    expect(predOob.text).toBe("A");
    expect(predOob.charCount).toBe(1);
  });

  it("enforces exact confidence thresholds and TTA improvement margin", () => {
    const empty = { text: "", geoMeanProb: ZERO_RATIO, minProb: ZERO_RATIO, charCount: 0 };
    const borderOk = {
      text: "ab",
      geoMeanProb: clampRatio(0.86),
      minProb: clampRatio(0.58),
      charCount: 2,
    };
    const lowGeo = {
      text: "ab",
      geoMeanProb: clampRatio(0.859),
      minProb: clampRatio(0.9),
      charCount: 2,
    };
    const lowMin = {
      text: "ab",
      geoMeanProb: clampRatio(0.95),
      minProb: clampRatio(0.579),
      charCount: 2,
    };
    expect(isLowConfidence(empty)).toBe(true);
    expect(isLowConfidence(borderOk)).toBe(false);
    expect(isLowConfidence(lowGeo)).toBe(true);
    expect(isLowConfidence(lowMin)).toBe(true);

    // Empty candidate never beats current; non-empty always beats empty
    expect(isBetterPrediction(empty, borderOk)).toBe(false);
    expect(isBetterPrediction(borderOk, empty)).toBe(true);

    // Margin check: 0.015 or less is not better, > 0.015 is better
    const base = {
      text: "a",
      geoMeanProb: clampRatio(0.8),
      minProb: clampRatio(0.8),
      charCount: 1,
    };
    const tinyGain = {
      text: "a",
      geoMeanProb: clampRatio(0.81),
      minProb: clampRatio(0.81),
      charCount: 1,
    };
    const clearGain = {
      text: "a",
      geoMeanProb: clampRatio(0.82),
      minProb: clampRatio(0.82),
      charCount: 1,
    };
    expect(isBetterPrediction(tinyGain, base)).toBe(false);
    expect(isBetterPrediction(clearGain, base)).toBe(true);
  });
});
