import { describe, expect, it } from "vitest";
import type { DetectedBox } from "../../model/types";
import { nms } from "./nms";

function makeBox(x1: number, y1: number, x2: number, y2: number, score = 0.9): DetectedBox {
  return {
    x1,
    y1,
    x2,
    y2,
    w: x2 - x1,
    h: y2 - y1,
    cx: (x1 + x2) * 0.5,
    cy: (y1 + y2) * 0.5,
    score,
  };
}

describe("nms", () => {
  it("suppresses overlapping lower-score boxes and keeps distinct ones", () => {
    const a = makeBox(0, 0, 100, 20, 0.95);
    const dup = makeBox(2, 1, 98, 19, 0.7);
    const other = makeBox(0, 40, 100, 60, 0.85);
    expect(nms([dup, other, a])).toEqual([a, other]);
  });
});
