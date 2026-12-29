import { describe, expect, it } from "vitest";
import type { DetectedBox } from "../../model/types";
import { orderLinesXyCut } from "./xycut";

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

describe("orderLinesXyCut", () => {
  it("orders two horizontal columns left-to-right, top-to-bottom", () => {
    const left1 = makeBox(10, 10, 150, 30);
    const left2 = makeBox(10, 40, 150, 60);
    const right1 = makeBox(250, 10, 390, 30);
    const right2 = makeBox(250, 40, 390, 60);
    const { lines, isVerticalBlock } = orderLinesXyCut([right2, left2, right1, left1], "h");
    expect(isVerticalBlock).toBe(false);
    expect(lines.map((l) => l.box)).toEqual([left1, left2, right1, right2]);
  });

  it("orders vertical Japanese columns right-to-left", () => {
    const rightCol = makeBox(200, 10, 224, 200);
    const leftCol = makeBox(150, 10, 174, 200);
    const { lines, isVerticalBlock } = orderLinesXyCut([leftCol, rightCol], "v");
    expect(isVerticalBlock).toBe(true);
    expect(lines.map((l) => l.box)).toEqual([rightCol, leftCol]);
  });

  it("handles empty input", () => {
    expect(orderLinesXyCut([], "auto")).toEqual({ lines: [], isVerticalBlock: false });
  });
});
