import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { extractDetectedBoxes } from "./outputs";

const detectionArb = fc.record({
  label: fc.integer({ min: 0, max: 5 }),
  corners: fc.tuple(
    fc.integer({ min: -500, max: 2500 }),
    fc.integer({ min: -500, max: 2500 }),
    fc.integer({ min: -500, max: 2500 }),
    fc.integer({ min: -500, max: 2500 }),
  ),
  score: fc.double({ min: 0, max: 1, noNaN: true }),
});

const classNamesArb = fc.dictionary(
  fc.integer({ min: 0, max: 4 }).map(String),
  fc.constantFrom("line_main", "line_ruby", "figure", "line_x"),
);

describe("extractDetectedBoxes (PBT)", () => {
  it("returns, in order, visible boxes inside the source whose fields agree with their corners", async () => {
    await fc.assert(
      fc.property(
        fc.array(detectionArb, { maxLength: 30 }),
        classNamesArb,
        fc.integer({ min: 1, max: 2000 }),
        fc.integer({ min: 1, max: 2000 }),
        (detections, names, srcW, srcH) => {
          const classNames = new Map(Object.entries(names).map(([id, name]) => [Number(id), name]));
          const found = extractDetectedBoxes(
            {
              labelsTensor: {
                data: new Int32Array(detections.map(({ label }) => label)),
                dims: [1, detections.length],
                type: "int32",
              },
              boxesTensor: {
                data: new Float32Array(detections.flatMap(({ corners }) => corners)),
                dims: [1, detections.length, 4],
                type: "float32",
              },
              scoresTensor: {
                data: new Float32Array(detections.map(({ score }) => score)),
                dims: [1, detections.length],
                type: "float32",
              },
            },
            classNames,
            srcW,
            srcH,
          );

          expect(found.length).toBeLessThanOrEqual(detections.length);
          const kept = detections.map(({ score }) => Math.fround(score));
          let from = 0;
          for (const box of found) {
            expect(box.x1).toBeGreaterThanOrEqual(0);
            expect(box.y1).toBeGreaterThanOrEqual(0);
            expect(box.x2).toBeLessThanOrEqual(srcW);
            expect(box.y2).toBeLessThanOrEqual(srcH);
            expect(box.w).toBe(box.x2 - box.x1);
            expect(box.h).toBe(box.y2 - box.y1);
            expect(Math.min(box.w, box.h)).toBeGreaterThanOrEqual(6);
            expect(box.cx).toBe((box.x1 + box.x2) / 2);
            expect(box.cy).toBe((box.y1 + box.y2) / 2);
            expect(box.score).toBeGreaterThanOrEqual(0.35);
            const at = kept.indexOf(box.score, from);
            expect(at).toBeGreaterThanOrEqual(from);
            from = at + 1;
          }
        },
      ),
    );
  });
});
