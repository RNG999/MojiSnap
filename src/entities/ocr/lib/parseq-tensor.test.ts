import { describe, expect, it } from "vitest";
import { buildParseqTensorData } from "./parseq-tensor";

describe("buildParseqTensorData", () => {
  it("converts RGBA to BGR normalized to [-1, 1] and supports invertDark", () => {
    const rgba = new Uint8ClampedArray([255, 0, 0, 255]); // pure red
    const normal = buildParseqTensorData(rgba, 1, false, false);
    expect(normal[0]).toBeCloseTo(-1, 5); // B
    expect(normal[1]).toBeCloseTo(-1, 5); // G
    expect(normal[2]).toBeCloseTo(1, 5); // R

    const inverted = buildParseqTensorData(rgba, 1, true, false);
    expect(inverted[0]).toBeCloseTo(1, 5); // 255 - B
    expect(inverted[1]).toBeCloseTo(1, 5); // 255 - G
    expect(inverted[2]).toBeCloseTo(-1, 5); // 255 - R
  });

  it("applies luminance stretch when normalizeContrast is enabled on sufficient contrast", () => {
    const pixels = 100;
    const rgba = new Uint8ClampedArray(pixels * 4);
    for (let i = 0; i < pixels; i++) {
      const v = i < 20 ? 60 : 200;
      rgba[i * 4] = v;
      rgba[i * 4 + 1] = v;
      rgba[i * 4 + 2] = v;
      rgba[i * 4 + 3] = 255;
    }
    const out = buildParseqTensorData(rgba, pixels, false, true);
    expect(out.length).toBe(3 * pixels);
    expect(out[0]).toBeCloseTo(-1, 2);
    expect(out[pixels - 1]).toBeCloseTo(1, 2);
  });
});
