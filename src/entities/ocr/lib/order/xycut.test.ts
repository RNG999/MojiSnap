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
  it("orders two horizontal columns left-to-right, top-to-bottom and assigns distinct blockIds", () => {
    const left1 = makeBox(10, 10, 150, 30);
    const left2 = makeBox(10, 40, 150, 60);
    const right1 = makeBox(250, 10, 390, 30);
    const right2 = makeBox(250, 40, 390, 60);
    const { lines, isVerticalBlock } = orderLinesXyCut([right2, left2, right1, left1], "h");
    expect(isVerticalBlock).toBe(false);
    expect(lines.map((l) => l.box)).toEqual([left1, left2, right1, right2]);
    expect(lines[0]?.blockId).not.toBe(lines[2]?.blockId);
    expect(lines.every((l) => !l.isVertical)).toBe(true);
  });

  it("orders vertical Japanese columns right-to-left and upper-to-lower across Y splits", () => {
    const topRight = makeBox(200, 10, 224, 100);
    const topLeft = makeBox(150, 10, 174, 100);
    const botRight = makeBox(200, 200, 224, 290);
    const botLeft = makeBox(150, 200, 174, 290);
    const { lines, isVerticalBlock } = orderLinesXyCut([botLeft, topLeft, botRight, topRight], "v");
    expect(isVerticalBlock).toBe(true);
    expect(lines.map((l) => l.box)).toEqual([topRight, topLeft, botRight, botLeft]);
    expect(lines.every((l) => l.isVertical)).toBe(true);
  });

  it("groups same-row horizontal boxes left-to-right and same-column vertical boxes top-to-bottom", () => {
    const rowLeft = makeBox(10, 10, 80, 30);
    const rowRight = makeBox(90, 12, 160, 32);
    const rowNext = makeBox(10, 40, 160, 60);
    const hRes = orderLinesXyCut([rowNext, rowRight, rowLeft], "h");
    expect(hRes.lines.map((l) => l.box)).toEqual([rowLeft, rowRight, rowNext]);

    const colTop = makeBox(100, 10, 120, 80);
    const colBot = makeBox(102, 85, 122, 155);
    const colLeft = makeBox(70, 10, 90, 155);
    const vRes = orderLinesXyCut([colLeft, colBot, colTop], "v");
    expect(vRes.lines.map((l) => l.box)).toEqual([colTop, colBot, colLeft]);
  });

  it("auto-detects vertical/horizontal blocks and handles empty inputs", () => {
    expect(orderLinesXyCut([], "auto")).toEqual({ lines: [], isVerticalBlock: false });
    expect(orderLinesXyCut([], "v")).toEqual({ lines: [], isVerticalBlock: true });

    const tall1 = makeBox(200, 10, 220, 120);
    const tall2 = makeBox(160, 10, 180, 120);
    const autoV = orderLinesXyCut([tall2, tall1], "auto");
    expect(autoV.isVerticalBlock).toBe(true);
    expect(autoV.lines.map((l) => l.box)).toEqual([tall1, tall2]);

    // In horizontal auto block, an unusually tall single box is still marked vertical
    const wide1 = makeBox(10, 10, 200, 30);
    const wide2 = makeBox(10, 36, 200, 56);
    const tallAccent = makeBox(210, 10, 230, 60);
    const autoH = orderLinesXyCut([wide1, wide2, tallAccent], "auto");
    expect(autoH.isVerticalBlock).toBe(false);
    const accentEntry = autoH.lines.find((l) => l.box === tallAccent);
    expect(accentEntry?.isVertical).toBe(true);
  });
});
