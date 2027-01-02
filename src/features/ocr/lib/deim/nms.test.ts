import { describe, expect, it } from "vitest";
import { nothing } from "../../../../shared/model";
import type { DetectedBox } from "../../model/types";
import { nms } from "./nms";

function createBox(x1: number, y1: number, x2: number, y2: number, score = 0.9): DetectedBox {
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
    className: nothing(),
    firstModel: nothing(),
  };
}

describe("nms", () => {
  it("suppresses overlapping lower-score boxes and keeps distinct or touching ones", () => {
    const a = createBox(0, 0, 100, 20, 0.95);
    const dup = createBox(2, 1, 98, 19, 0.7);
    const touching = createBox(100, 0, 200, 20, 0.88);
    const other = createBox(0, 40, 100, 60, 0.85);
    expect(nms([dup, other, touching, a])).toEqual([a, touching, other]);
  });

  it("enforces IoU threshold boundary (>= suppresses, < keeps)", () => {
    // a: 100x20 (area 2000), b: shifted by 45 -> inter = 55x20 = 1100, union = 2900, iou = 0.379 >= 0.35
    const a = createBox(0, 0, 100, 20, 0.9);
    const overIou = createBox(45, 0, 145, 20, 0.8);
    expect(nms([overIou, a])).toEqual([a]);

    // shifted by 50 -> inter = 50x20 = 1000, union = 3000, iou = 0.333 < 0.35, contain = 0.5 < 0.7
    const underIou = createBox(50, 0, 150, 20, 0.8);
    expect(nms([underIou, a])).toEqual([a, underIou]);
  });

  it("enforces containment threshold boundary even when IoU is small", () => {
    const big = createBox(0, 0, 200, 100, 0.95); // area 20000
    // small box inside big: 20x10 (area 200), iou = 0.01 < 0.35, contain = 1.0 >= 0.7 -> suppressed
    const contained = createBox(10, 10, 30, 20, 0.8);
    expect(nms([contained, big])).toEqual([big]);

    // partially overlapping small box: 20x10, 13px inside -> contain = 0.65 < 0.7 -> kept
    const partial = createBox(187, 10, 207, 20, 0.8);
    expect(nms([partial, big])).toEqual([big, partial]);
  });
});
