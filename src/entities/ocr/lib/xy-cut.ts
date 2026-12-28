import type { DetectedBox, DirMode, OrderedLine } from "../model/types";

interface GapCut {
  readonly pos: number;
  readonly size: number;
}

const MAX_XY_CUT_DEPTH = 12;

function median(values: readonly number[], fallback: number): number {
  if (values.length === 0) {
    return fallback;
  }
  const sorted = values.toSorted((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] || fallback;
}

function findLargestGap(boxes: readonly DetectedBox[], axis: "x" | "y"): GapCut | undefined {
  if (boxes.length < 2) {
    return undefined;
  }
  const intervals = boxes
    .map((b) => (axis === "x" ? { s: b.x1, e: b.x2 } : { s: b.y1, e: b.y2 }))
    .toSorted((a, b) => a.s - b.s);

  let mergedEnd = intervals[0].e;
  let bestGap: GapCut | undefined;

  for (let i = 1; i < intervals.length; i++) {
    const cur = intervals[i];
    if (cur.s > mergedEnd) {
      const size = cur.s - mergedEnd;
      if (!bestGap || size > bestGap.size) {
        bestGap = { pos: (mergedEnd + cur.s) * 0.5, size };
      }
      mergedEnd = cur.e;
    } else if (cur.e > mergedEnd) {
      mergedEnd = cur.e;
    }
  }
  return bestGap;
}

function chooseSplitAxis(
  xGap: GapCut | undefined,
  yGap: GapCut | undefined,
  charSize: number,
  isVerticalBlock: boolean,
): { readonly axis: "x" | "y"; readonly pos: number } | undefined {
  const primaryGap = isVerticalBlock ? yGap : xGap;
  const secondaryGap = isVerticalBlock ? xGap : yGap;
  const primaryAxis = isVerticalBlock ? "y" : "x";
  const secondaryAxis = isVerticalBlock ? "x" : "y";

  const primaryValid = primaryGap && primaryGap.size >= charSize * 1.1 ? primaryGap : undefined;
  const secondaryValid =
    secondaryGap && secondaryGap.size >= charSize * 1.55 ? secondaryGap : undefined;

  if (primaryValid && secondaryValid) {
    return secondaryValid.size > primaryValid.size * 1.6
      ? { axis: secondaryAxis, pos: secondaryValid.pos }
      : { axis: primaryAxis, pos: primaryValid.pos };
  }
  if (primaryValid) {
    return { axis: primaryAxis, pos: primaryValid.pos };
  }
  if (secondaryValid) {
    return { axis: secondaryAxis, pos: secondaryValid.pos };
  }
  return undefined;
}

function sortVerticalLeaf(lines: readonly DetectedBox[]): DetectedBox[] {
  const medianW = median(
    lines.map((l) => l.w),
    20,
  );
  const colTol = Math.max(10, medianW * 0.65);
  const byRight = lines.toSorted((a, b) => b.cx - a.cx);
  const columns: Array<{ cx: number; items: DetectedBox[] }> = [];

  for (const line of byRight) {
    const col = columns.find((c) => Math.abs(c.cx - line.cx) <= colTol);
    if (col) {
      col.items.push(line);
      col.cx = col.items.reduce((acc, item) => acc + item.cx, 0) / col.items.length;
    } else {
      columns.push({ cx: line.cx, items: [line] });
    }
  }

  columns.sort((a, b) => b.cx - a.cx);
  const ordered: DetectedBox[] = [];
  for (const col of columns) {
    col.items.sort((a, b) => a.y1 - b.y1);
    ordered.push(...col.items);
  }
  return ordered;
}

function sortHorizontalLeaf(lines: readonly DetectedBox[]): DetectedBox[] {
  const medianH = median(
    lines.map((l) => l.h),
    20,
  );
  const rowTol = Math.max(8, medianH * 0.55);
  const byTop = lines.toSorted((a, b) => a.cy - b.cy);
  const rows: Array<{ cy: number; items: DetectedBox[] }> = [];

  for (const line of byTop) {
    const row = rows.find((r) => Math.abs(r.cy - line.cy) <= rowTol);
    if (row) {
      row.items.push(line);
      row.cy = row.items.reduce((acc, item) => acc + item.cy, 0) / row.items.length;
    } else {
      rows.push({ cy: line.cy, items: [line] });
    }
  }

  rows.sort((a, b) => a.cy - b.cy);
  const ordered: DetectedBox[] = [];
  for (const row of rows) {
    row.items.sort((a, b) => a.x1 - b.x1);
    ordered.push(...row.items);
  }
  return ordered;
}

function sortLeafBlock(lines: readonly DetectedBox[], isVerticalBlock: boolean): DetectedBox[] {
  if (lines.length <= 1) {
    return [...lines];
  }
  return isVerticalBlock ? sortVerticalLeaf(lines) : sortHorizontalLeaf(lines);
}

function splitXyCutBlocks(
  boxes: readonly DetectedBox[],
  charSize: number,
  isVerticalBlock: boolean,
  depth: number,
): DetectedBox[][] {
  if (boxes.length <= 1 || depth >= MAX_XY_CUT_DEPTH) {
    return [sortLeafBlock(boxes, isVerticalBlock)];
  }

  const split = chooseSplitAxis(
    findLargestGap(boxes, "x"),
    findLargestGap(boxes, "y"),
    charSize,
    isVerticalBlock,
  );
  if (!split) {
    return [sortLeafBlock(boxes, isVerticalBlock)];
  }

  const first: DetectedBox[] = [];
  const second: DetectedBox[] = [];
  for (const box of boxes) {
    const center = split.axis === "x" ? box.cx : box.cy;
    if (center < split.pos) {
      first.push(box);
    } else {
      second.push(box);
    }
  }

  if (first.length === 0 || second.length === 0) {
    return [sortLeafBlock(boxes, isVerticalBlock)];
  }

  // 縦書きの X 分割は右ブロック（second）→左ブロック（first）の順で読む
  const orderedGroups = split.axis === "x" && isVerticalBlock ? [second, first] : [first, second];
  return [
    ...splitXyCutBlocks(orderedGroups[0], charSize, isVerticalBlock, depth + 1),
    ...splitXyCutBlocks(orderedGroups[1], charSize, isVerticalBlock, depth + 1),
  ];
}

function resolveLineVertical(
  box: DetectedBox,
  dirMode: DirMode,
  isVerticalBlock: boolean,
): boolean {
  if (dirMode === "v") {
    return true;
  }
  if (dirMode === "h") {
    return false;
  }
  return isVerticalBlock ? box.h >= box.w * 0.8 : box.h > box.w * 1.4;
}

function resolveBlockVertical(lines: readonly DetectedBox[], dirMode: DirMode): boolean {
  if (dirMode === "v") {
    return true;
  }
  if (dirMode === "h") {
    return false;
  }
  return lines.filter((l) => l.h > l.w * 1.15).length * 2 >= lines.length;
}

export function orderLinesXyCut(
  lines: readonly DetectedBox[],
  dirMode: DirMode,
): { readonly lines: OrderedLine[]; readonly isVerticalBlock: boolean } {
  if (lines.length === 0) {
    return { lines: [], isVerticalBlock: dirMode === "v" };
  }

  const isVerticalBlock = resolveBlockVertical(lines, dirMode);

  const charSize = median(
    lines.map((l) => (isVerticalBlock ? l.w : l.h)),
    20,
  );
  const blocks = splitXyCutBlocks(lines, charSize, isVerticalBlock, 0);

  const ordered: OrderedLine[] = [];
  for (let blockId = 0; blockId < blocks.length; blockId++) {
    for (const box of blocks[blockId]) {
      ordered.push({
        box,
        blockId,
        isVertical: resolveLineVertical(box, dirMode, isVerticalBlock),
      });
    }
  }
  return { lines: ordered, isVerticalBlock };
}
