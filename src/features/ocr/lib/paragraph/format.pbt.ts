import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { nothing } from "../../../../shared/model";
import type { DetectedBox } from "../../model/types";
import { sanitizeOcrText } from "../sanitize/text";
import { formatRecognizedLines } from "./format";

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

describe("formatRecognizedLines (PBT)", () => {
  it("always produces sanitized text", async () => {
    await fc.assert(
      fc.property(
        fc.array(fc.tuple(detectedBoxArb, fc.string({ maxLength: 40 })), { maxLength: 15 }),
        (pairs) => {
          const lines = pairs.map(([box, text]) => ({
            box,
            blockId: 0,
            isVertical: false,
            text,
          }));
          const out = formatRecognizedLines(lines);
          expect(sanitizeOcrText(out)).toBe(out);
        },
      ),
    );
  });
});
