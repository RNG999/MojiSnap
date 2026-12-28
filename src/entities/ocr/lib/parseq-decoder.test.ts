import { describe, expect, it } from "vitest";
import { clampRatio } from "../../../shared/model";
import { decodeParseqLogits, isBetterPrediction, isLowConfidence } from "./parseq-decoder";

describe("parseq-decoder", () => {
  it("decodes argmax characters until EOS (index 0)", () => {
    const logits = new Float32Array([-5, 10, -5, -5, -5, -5, 10, -5, 10, -5, -5, -5]);
    const pred = decodeParseqLogits(logits, 3, 4, ["A", "B", "C"]);
    expect(pred.text).toBe("AB");
    expect(pred.charCount).toBe(2);
    expect(pred.geoMeanProb).toBeGreaterThan(0.99);
    expect(isLowConfidence(pred)).toBe(false);
  });

  it("compares candidate predictions with improvement margin", () => {
    const low = { text: "a", geoMeanProb: clampRatio(0.7), minProb: clampRatio(0.5), charCount: 1 };
    const high = {
      text: "ab",
      geoMeanProb: clampRatio(0.95),
      minProb: clampRatio(0.9),
      charCount: 2,
    };
    expect(isLowConfidence(low)).toBe(true);
    expect(isBetterPrediction(high, low)).toBe(true);
    expect(isBetterPrediction(low, high)).toBe(false);
  });
});
