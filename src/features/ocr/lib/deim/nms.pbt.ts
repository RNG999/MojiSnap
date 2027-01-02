import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { nothing } from "../../../../shared/model";
import type { DetectedBox } from "../../model/types";
import { nms } from "./nms";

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

describe("nms (PBT)", () => {
  it("is idempotent, score-descending, and returns a subset", async () => {
    await fc.assert(
      fc.property(fc.array(detectedBoxArb, { maxLength: 40 }), (boxes) => {
        const once = nms(boxes);
        const twice = nms(once);
        expect(twice).toEqual(once);
        expect(once.length).toBeLessThanOrEqual(boxes.length);
        for (let i = 1; i < once.length; i++) {
          const prev = once[i - 1];
          const curr = once[i];
          if (prev && curr) {
            expect(prev.score).toBeGreaterThanOrEqual(curr.score);
          }
        }
      }),
    );
  });
});
