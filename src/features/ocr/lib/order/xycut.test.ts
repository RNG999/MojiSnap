import { describe, expect, it } from "vitest";
import { nothing } from "../../../../shared/model";
import type { DetectedBox } from "../../model/types";
import { orderLinesXyCut } from "./xycut";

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

describe("orderLinesXyCut", () => {
  it("orders two horizontal columns left-to-right, top-to-bottom and assigns distinct blockIds", () => {
    const left1 = createBox(10, 10, 150, 30);
    const left2 = createBox(10, 40, 150, 60);
    const right1 = createBox(250, 10, 390, 30);
    const right2 = createBox(250, 40, 390, 60);
    const { lines, isVerticalBlock } = orderLinesXyCut([right2, left2, right1, left1], "h");
    expect(isVerticalBlock).toBe(false);
    expect(lines.map((l) => l.box)).toEqual([left1, left2, right1, right2]);
    expect(lines[0]?.blockId).toBe(lines[1]?.blockId);
    expect(lines[0]?.blockId).not.toBe(lines[2]?.blockId);
    expect(lines.every((l) => !l.isVertical)).toBe(true);
  });

  it("prefers secondary Y split over primary X split when Y gap exceeds 1.6x X gap, and splits Y-only when X gap is below threshold", () => {
    // charSize = 20: xGap = 30 (>= 22), yGap = 60 (> 30 * 1.6 = 48) -> Y split wins (top row before bottom row)
    const topL = createBox(0, 0, 100, 20);
    const topR = createBox(130, 0, 230, 20);
    const botL = createBox(0, 80, 100, 100);
    const botR = createBox(130, 80, 230, 100);
    const yWins = orderLinesXyCut([botR, topR, botL, topL], "h");
    expect(yWins.lines.map((l) => l.box)).toEqual([topL, topR, botL, botR]);

    // xGap = 30, yGap = 40 (<= 48) -> X split wins (left col before right col)
    const botLClose = createBox(0, 60, 100, 80);
    const botRClose = createBox(130, 60, 230, 80);
    const xWins = orderLinesXyCut([botRClose, topR, botLClose, topL], "h");
    expect(xWins.lines.map((l) => l.box)).toEqual([topL, botLClose, topR, botRClose]);

    // No X gap (overlapping X), large Y gap (40 >= 31) -> secondary Y split
    const upper = createBox(0, 0, 150, 20);
    const lower = createBox(20, 60, 170, 80);
    const yOnly = orderLinesXyCut([lower, upper], "h");
    expect(yOnly.lines.map((l) => l.box)).toEqual([upper, lower]);
    expect(yOnly.lines[0]?.blockId).not.toBe(yOnly.lines[1]?.blockId);
  });

  it("orders vertical Japanese columns right-to-left and upper-to-lower across Y splits", () => {
    const topRight = createBox(200, 10, 224, 100);
    const topLeft = createBox(150, 10, 174, 100);
    const botRight = createBox(200, 200, 224, 290);
    const botLeft = createBox(150, 200, 174, 290);
    const { lines, isVerticalBlock } = orderLinesXyCut([botLeft, topLeft, botRight, topRight], "v");
    expect(isVerticalBlock).toBe(true);
    expect(lines.map((l) => l.box)).toEqual([topRight, topLeft, botRight, botLeft]);
    expect(lines.every((l) => l.isVertical)).toBe(true);

    // X-only split in vertical mode (overlapping Y, large X gap >= 1.55 * 20 = 31) -> right block before left
    const rightBlock = createBox(200, 0, 220, 150);
    const leftBlock = createBox(100, 20, 120, 170);
    const xOnlyV = orderLinesXyCut([leftBlock, rightBlock], "v");
    expect(xOnlyV.lines.map((l) => l.box)).toEqual([rightBlock, leftBlock]);
    expect(xOnlyV.lines[0]?.blockId).not.toBe(xOnlyV.lines[1]?.blockId);
  });

  it("groups multi-item same-row horizontal and same-column vertical leaves without splitting", () => {
    // 3 boxes on same row with slight Y jitter -> grouped into single row, sorted by x1
    const r1 = createBox(10, 10, 50, 30);
    const r2 = createBox(58, 13, 98, 33);
    const r3 = createBox(106, 15, 146, 35);
    const rNext = createBox(10, 42, 146, 62);
    const hResult = orderLinesXyCut([rNext, r3, r1, r2], "h");
    expect(hResult.lines.map((l) => l.box)).toEqual([r1, r2, r3, rNext]);
    expect(new Set(hResult.lines.map((l) => l.blockId)).size).toBe(1);

    // 3 boxes on same vertical column with slight X jitter -> grouped into single column, sorted by y1
    const c1 = createBox(100, 10, 120, 50);
    const c2 = createBox(103, 56, 123, 96);
    const c3 = createBox(105, 102, 125, 142);
    const cLeft = createBox(70, 10, 90, 142);
    const vResult = orderLinesXyCut([cLeft, c3, c1, c2], "v");
    expect(vResult.lines.map((l) => l.box)).toEqual([c1, c2, c3, cLeft]);
  });

  it("auto-detects vertical/horizontal blocks, per-line orientation thresholds, and deep splits", () => {
    expect(orderLinesXyCut([], "auto")).toEqual({ lines: [], isVerticalBlock: false });
    expect(orderLinesXyCut([], "v")).toEqual({ lines: [], isVerticalBlock: true });

    // Auto vertical block: square-ish box (h >= w*0.8) is vertical, flat box (h < w*0.8) is horizontal
    const tall1 = createBox(200, 10, 220, 120);
    const tall2 = createBox(160, 10, 180, 120);
    const squareIsh = createBox(120, 10, 140, 28); // h=18 >= 20*0.8=16 -> vertical
    const flatHeader = createBox(60, 10, 110, 25); // h=15 < 50*0.8=40 -> horizontal
    const autoV = orderLinesXyCut([flatHeader, squareIsh, tall2, tall1], "auto");
    expect(autoV.isVerticalBlock).toBe(true);
    expect(autoV.lines.find((l) => l.box === squareIsh)?.isVertical).toBe(true);
    expect(autoV.lines.find((l) => l.box === flatHeader)?.isVertical).toBe(false);

    // Auto horizontal block: moderate box (h <= w*1.4) is horizontal, very tall (h > w*1.4) is vertical
    const wide1 = createBox(10, 10, 200, 30);
    const wide2 = createBox(10, 36, 200, 56);
    const wide3 = createBox(10, 62, 200, 82);
    const slightlyTall = createBox(210, 10, 230, 36); // h=26 <= 20*1.4=28 -> horizontal
    const veryTall = createBox(240, 10, 260, 60); // h=50 > 20*1.4=28 -> vertical
    const autoH = orderLinesXyCut([wide1, wide2, wide3, slightlyTall, veryTall], "auto");
    expect(autoH.isVerticalBlock).toBe(false);
    expect(autoH.lines.find((l) => l.box === slightlyTall)?.isVertical).toBe(false);
    expect(autoH.lines.find((l) => l.box === veryTall)?.isVertical).toBe(true);

    // Deep chain (> MAX_XY_CUT_DEPTH = 12) terminates cleanly in exact reading order
    const chain = Array.from({ length: 15 }, (_, i) => createBox(0, i * 60, 100, i * 60 + 20));
    const deepResult = orderLinesXyCut([...chain].toReversed(), "h");
    expect(deepResult.lines.map((l) => l.box)).toEqual(chain);
  });
});
