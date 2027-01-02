import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { nothing } from "../../../../shared/model";
import type { DetectedBox } from "../../model/types";
import { orderLinesXyCut } from "./xycut";

const detectedBoxArb: fc.Arbitrary<DetectedBox> = fc
  .record({
    x1: fc.integer({ min: 0, max: 1000 }),
    y1: fc.integer({ min: 0, max: 1000 }),
    w: fc.integer({ min: 6, max: 300 }),
    h: fc.integer({ min: 6, max: 300 }),
    score: fc.double({ min: 0.35, max: 1, noNaN: true }),
  })
  .map(({ x1, y1, w, h, score }) => ({
    x1,
    y1,
    x2: x1 + w,
    y2: y1 + h,
    w,
    h,
    cx: x1 + w * 0.5,
    cy: y1 + h * 0.5,
    score,
    className: nothing(),
    firstModel: nothing(),
  }));

describe("orderLinesXyCut (PBT)", () => {
  it("is a strict permutation (never drops or duplicates boxes)", async () => {
    await fc.assert(
      fc.property(
        fc.array(detectedBoxArb, { maxLength: 40 }),
        fc.constantFrom("auto" as const, "h" as const, "v" as const),
        (boxes, writingMode) => {
          const { lines } = orderLinesXyCut(boxes, writingMode);
          expect(lines).toHaveLength(boxes.length);
          const inputSet = new Set(boxes);
          const outputSet = new Set(lines.map((l) => l.box));
          expect(outputSet.size).toBe(inputSet.size);
          for (const box of outputSet) {
            expect(inputSet.has(box)).toBe(true);
          }
          // Canonical reading order is idempotent on already-ordered boxes
          const reordered = orderLinesXyCut(
            lines.map((l) => l.box),
            writingMode,
          ).lines;
          expect(reordered.map((l) => l.box)).toEqual(lines.map((l) => l.box));
        },
      ),
    );
  });
});
