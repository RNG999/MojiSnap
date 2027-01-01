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
  it("always produces a positive DeviceRect strictly within image bounds", async () => {
    await fc.assert(
      fc.property(
        arbRect,
        fc.double({ min: -2, max: 4000, noNaN: true }),
        fc.double({ min: -2, max: 4000, noNaN: true }),
        fc.integer({ min: 1, max: 4000 }),
        fc.integer({ min: 1, max: 4000 }),
        (rect, vw, vh, maxW, maxH) => {
          const result = scaleCssRectToDevice(
            rect,
            { kind: "viewport", size: { width: vw, height: vh } },
            { width: maxW, height: maxH },
          );
          if (result.kind === "just") {
            const r = result.value;
            expect(r.x).toBeGreaterThanOrEqual(0);
            expect(r.y).toBeGreaterThanOrEqual(0);
            expect(r.width).toBeGreaterThan(0);
            expect(r.height).toBeGreaterThan(0);
            expect(r.x + r.width).toBeLessThanOrEqual(maxW);
            expect(r.y + r.height).toBeLessThanOrEqual(maxH);
          }
        },
      ),
      {
        numRuns: 150,
        examples: [[{ x: 0, y: 0, width: 0, height: 0 }, Number.MIN_VALUE, Number.MIN_VALUE, 1, 1]],
      },
    );
  });

  it("satisfies dimensional scaling proportionality for integer in-bounds rects", async () => {
    await fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 300 }),
        fc.integer({ min: 0, max: 300 }),
        fc.integer({ min: 1, max: 300 }),
        fc.integer({ min: 1, max: 300 }),
        fc.constantFrom(1, 2, 3),
        (x, y, width, height, k) => {
          const result = scaleCssRectToDevice(
            { x, y, width, height },
            { kind: "viewport", size: { width: 1000, height: 1000 } },
            {
              width: 1000 * k,
              height: 1000 * k,
            },
          );
          expect(result.kind).toBe("just");
          if (result.kind === "just") {
            expect(result.value.x).toBe(x * k);
            expect(result.value.y).toBe(y * k);
            expect(result.value.width).toBe(width * k);
            expect(result.value.height).toBe(height * k);
          }
        },
      ),
      { numRuns: 100 },
    );
  });

  it("maps any in-viewport rect strictly within image bounds for viewport scale", async () => {
    await fc.assert(
      fc.property(
        fc.record({
          vw: fc.integer({ min: 200, max: 1200 }),
          vh: fc.integer({ min: 200, max: 1200 }),
          imgW: fc.integer({ min: 200, max: 2400 }),
          imgH: fc.integer({ min: 200, max: 2400 }),
          rx: fc.double({ min: 0, max: 0.9, noNaN: true }),
          ry: fc.double({ min: 0, max: 0.9, noNaN: true }),
        }),
        ({ vw, vh, imgW, imgH, rx, ry }) => {
          const x = Math.floor(vw * rx);
          const y = Math.floor(vh * ry);
          const rect: Rect = {
            x,
            y,
            width: Math.max(10, Math.floor((vw - x) * 0.5)),
            height: Math.max(10, Math.floor((vh - y) * 0.5)),
          };
          const result = scaleCssRectToDevice(
            rect,
            { kind: "viewport", size: { width: vw, height: vh } },
            { width: imgW, height: imgH },
          );
          expect(result.kind).toBe("just");
          if (result.kind === "just") {
            expect(result.value.x).toBeGreaterThanOrEqual(0);
            expect(result.value.y).toBeGreaterThanOrEqual(0);
            expect(result.value.x + result.value.width).toBeLessThanOrEqual(imgW);
            expect(result.value.y + result.value.height).toBeLessThanOrEqual(imgH);
          }
        },
      ),
      { numRuns: 150 },
    );
  });

  it("scaleDeviceToModel always produces positive ModelPx <= modelSize for px <= paddedSize", async () => {
    await fc.assert(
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
