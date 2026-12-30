import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { buildParseqTensorData } from "./tensor";

describe("buildParseqTensorData (PBT)", () => {
  it("always produces finite values in [-1, 1] of length 3 * planeSize", async () => {
    await fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 32 }),
        fc.boolean(),
        fc.boolean(),
        (planeSize, invertDark, normalizeContrast) => {
          const rgba = new Uint8ClampedArray(planeSize * 4);
          for (let i = 0; i < rgba.length; i++) {
            rgba[i] = (i * 53) % 256;
          }
          const tensor = buildParseqTensorData(rgba, planeSize, invertDark, normalizeContrast);
          expect(tensor.length).toBe(3 * planeSize);
          for (const v of tensor) {
            expect(Number.isFinite(v)).toBe(true);
            expect(v).toBeGreaterThanOrEqual(-1.0001);
            expect(v).toBeLessThanOrEqual(1.0001);
          }
        },
      ),
    );
  });
});
