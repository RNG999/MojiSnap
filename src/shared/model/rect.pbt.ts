import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { asDevicePx } from "./brand";
import { scaleCssRectToDevice, scaleDeviceToModel, type Rect } from "./rect";

const arbRect: fc.Arbitrary<Rect> = fc.record({
  x: fc.double({ min: -100, max: 2000, noNaN: true }),
  y: fc.double({ min: -100, max: 2000, noNaN: true }),
  width: fc.double({ min: 0, max: 2000, noNaN: true }),
  height: fc.double({ min: 0, max: 2000, noNaN: true }),
});

describe("scaleCssRectToDevice (Units of Measure: CssPx -> DevicePx PBT)", () => {
  it("always produces a positive DeviceRect strictly within image bounds", () => {
    fc.assert(
      fc.property(
        arbRect,
        fc.double({ min: -2, max: 4, noNaN: true }),
        fc.integer({ min: 1, max: 4000 }),
        fc.integer({ min: 1, max: 4000 }),
        (rect, dpr, maxW, maxH) => {
          const res = scaleCssRectToDevice(rect, dpr, { width: maxW, height: maxH });
          if (res.kind === "just") {
            const r = res.value;
            expect(r.x).toBeGreaterThanOrEqual(0);
            expect(r.y).toBeGreaterThanOrEqual(0);
            expect(r.width).toBeGreaterThan(0);
            expect(r.height).toBeGreaterThan(0);
            expect(r.x + r.width).toBeLessThanOrEqual(maxW);
            expect(r.y + r.height).toBeLessThanOrEqual(maxH);
          }
        },
      ),
      { numRuns: 150 },
    );
  });

  it("satisfies dimensional scaling proportionality for integer in-bounds rects", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 300 }),
        fc.integer({ min: 0, max: 300 }),
        fc.integer({ min: 1, max: 300 }),
        fc.integer({ min: 1, max: 300 }),
        fc.constantFrom(1, 2, 3),
        (x, y, width, height, k) => {
          const res = scaleCssRectToDevice({ x, y, width, height }, k, {
            width: 4000,
            height: 4000,
          });
          expect(res.kind).toBe("just");
          if (res.kind === "just") {
            expect(res.value.x).toBe(x * k);
            expect(res.value.y).toBe(y * k);
            expect(res.value.width).toBe(width * k);
            expect(res.value.height).toBe(height * k);
          }
        },
      ),
      { numRuns: 100 },
    );
  });

  it("scaleDeviceToModel always produces positive ModelPx <= modelSize for px <= paddedSize", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 2000 }),
        fc.integer({ min: 1, max: 2000 }),
        fc.constantFrom(384, 640),
        (rawPx, extra, modelSize) => {
          const paddedSize = rawPx + extra;
          const out = scaleDeviceToModel(asDevicePx(rawPx), modelSize, paddedSize);
          expect(out).toBeGreaterThanOrEqual(1);
          expect(out).toBeLessThanOrEqual(modelSize);
        },
      ),
      { numRuns: 100 },
    );
  });
});
