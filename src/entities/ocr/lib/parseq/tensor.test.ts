import { describe, expect, it } from "vitest";
import { buildParseqTensorData } from "./tensor";

describe("buildParseqTensorData", () => {
  it("converts RGBA to BGR normalized to [-1, 1] and supports invertDark", () => {
    const rgba = new Uint8ClampedArray([255, 127.5, 0, 255]); // R=255, G=128, B=0
    const normal = buildParseqTensorData(rgba, 1, false, false);
    expect(normal[0]).toBeCloseTo(-1, 5); // B
    expect(normal[1]).toBeCloseTo(128 / 127.5 - 1, 5); // G
    expect(normal[2]).toBeCloseTo(1, 5); // R

    const inverted = buildParseqTensorData(rgba, 1, true, false);
    expect(inverted[0]).toBeCloseTo(1, 5); // 255 - B
    expect(inverted[1]).toBeCloseTo((255 - 128) / 127.5 - 1, 5); // 255 - G
    expect(inverted[2]).toBeCloseTo(-1, 5); // 255 - R
  });

  it("stretches luminance on high-contrast light/dark backgrounds and falls back on low contrast", () => {
    const pixels = 100;
    // Light background (p50 = 200 >= 115 -> no local invert)
    const lightRgba = new Uint8ClampedArray(pixels * 4);
    for (let i = 0; i < pixels; i++) {
      const v = i < 20 ? 60 : 200;
      lightRgba[i * 4] = v;
      lightRgba[i * 4 + 1] = v;
      lightRgba[i * 4 + 2] = v;
      lightRgba[i * 4 + 3] = 255;
    }
    const outLight = buildParseqTensorData(lightRgba, pixels, false, true);
    expect(outLight.length).toBe(3 * pixels);
    expect(outLight[0]).toBeCloseTo(-1, 2);
    expect(outLight[pixels]).toBeCloseTo(-1, 2);
    expect(outLight[2 * pixels]).toBeCloseTo(-1, 2);
    expect(outLight[pixels - 1]).toBeCloseTo(1, 2);

    // Dark background (p50 = 40 < 115 -> invertLocal = true)
    const darkRgba = new Uint8ClampedArray(pixels * 4);
    for (let i = 0; i < pixels; i++) {
      const v = i < 80 ? 40 : 220;
      darkRgba[i * 4] = v;
      darkRgba[i * 4 + 1] = v;
      darkRgba[i * 4 + 2] = v;
      darkRgba[i * 4 + 3] = 255;
    }
    const outDark = buildParseqTensorData(darkRgba, pixels, false, true);
    // Dark background pixel (40) is inverted to bright (+1), bright text (220) to dark (-1)
    expect(outDark[0]).toBeCloseTo(1, 2);
    expect(outDark[pixels - 1]).toBeCloseTo(-1, 2);

    // Low contrast (range = 10 < 18) falls back to raw BGR with invertDark respected
    const lowRgba = new Uint8ClampedArray(pixels * 4);
    for (let i = 0; i < pixels; i++) {
      lowRgba[i * 4] = 100; // R
      lowRgba[i * 4 + 1] = 100; // G
      lowRgba[i * 4 + 2] = 110; // B
      lowRgba[i * 4 + 3] = 255;
    }
    const outLow = buildParseqTensorData(lowRgba, pixels, false, true);
    expect(outLow[0]).toBeCloseTo(110 / 127.5 - 1, 4); // B channel distinct from R
    expect(outLow[2 * pixels]).toBeCloseTo(100 / 127.5 - 1, 4); // R channel
  });
});
