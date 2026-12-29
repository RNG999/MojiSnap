import { just, maybe, nothing, type Maybe } from "../../../../shared/model";
import type { DirMode } from "../../model/direction";
import type { DetectedBox, OrderedLine } from "../../model/types";

interface GapCut {
  readonly pos: number;
  readonly size: number;
}

interface LeafGroup {
  readonly center: number;
  readonly items: readonly DetectedBox[];
}

const MAX_XY_CUT_DEPTH = 12;

function median(values: readonly number[], fallback: number): number {
  if (values.length === 0) {
    return fallback;
  }
  const sorted = values.toSorted((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] || fallback;
}

function findLargestGap(boxes: readonly DetectedBox[], axis: "x" | "y"): Maybe<GapCut> {
  if (boxes.length < 2) {
    return nothing();
  }
  const intervals = boxes
    .map((b) => (axis === "x" ? { s: b.x1, e: b.x2 } : { s: b.y1, e: b.y2 }))
    .toSorted((a, b) => a.s - b.s);

  const firstInterval = intervals[0];
  if (!firstInterval) {
    return nothing();
  }

  const result = intervals.slice(1).reduce<{
    readonly mergedEnd: number;
    readonly bestGap: Maybe<GapCut>;
  }>(
    (acc, cur) => {
      if (cur.s > acc.mergedEnd) {
        const size = cur.s - acc.mergedEnd;
        const nextBest =
          acc.bestGap.kind === "nothing" || size > acc.bestGap.value.size
            ? just({ pos: (acc.mergedEnd + cur.s) * 0.5, size })
            : acc.bestGap;
        return { mergedEnd: cur.e, bestGap: nextBest };
      }
      return { mergedEnd: Math.max(acc.mergedEnd, cur.e), bestGap: acc.bestGap };
    },
    { mergedEnd: firstInterval.e, bestGap: nothing() },
  );

  return result.bestGap;
}

function chooseSplitAxis(
  xGap: Maybe<GapCut>,
  yGap: Maybe<GapCut>,
  charSize: number,
  isVerticalBlock: boolean,
): Maybe<{ readonly axis: "x" | "y"; readonly pos: number }> {
  const primaryGap = isVerticalBlock ? yGap : xGap;
  const secondaryGap = isVerticalBlock ? xGap : yGap;
  const primaryAxis = isVerticalBlock ? "y" : "x";
  const secondaryAxis = isVerticalBlock ? "x" : "y";

  const primaryValid =
    primaryGap.kind === "just" && primaryGap.value.size >= charSize * 1.1
      ? primaryGap.value
      : undefined;
  const secondaryValid =
    secondaryGap.kind === "just" && secondaryGap.value.size >= charSize * 1.55
      ? secondaryGap.value
      : undefined;

  if (primaryValid && secondaryValid) {
    return just(
      secondaryValid.size > primaryValid.size * 1.6
        ? { axis: secondaryAxis, pos: secondaryValid.pos }
        : { axis: primaryAxis, pos: primaryValid.pos },
    );
  }
  if (primaryValid) {
    return just({ axis: primaryAxis, pos: primaryValid.pos });
  }
  if (secondaryValid) {
    return just({ axis: secondaryAxis, pos: secondaryValid.pos });
  }
  return nothing();
}

function groupByAxis(
  sortedLines: readonly DetectedBox[],
  tolerance: number,
  getCoord: (box: DetectedBox) => number,
): readonly LeafGroup[] {
  return sortedLines.reduce<readonly LeafGroup[]>((groups, line) => {
    const coord = getCoord(line);
    const matchIdx = groups.findIndex((g) => Math.abs(g.center - coord) <= tolerance);
    if (matchIdx === -1) {
      return [...groups, { center: coord, items: [line] }];
    }
    return groups.map((g, idx) => {
      if (idx !== matchIdx) {
        return g;
      }
      const nextItems = [...g.items, line];
      const nextCenter =
        nextItems.reduce((acc, item) => acc + getCoord(item), 0) / nextItems.length;
      return { center: nextCenter, items: nextItems };
    });
  }, []);
}

function sortVerticalLeaf(lines: readonly DetectedBox[]): readonly DetectedBox[] {
  const medianW = median(
    lines.map((l) => l.w),
    20,
  );
  const colTol = Math.max(10, medianW * 0.65);
  const byRight = lines.toSorted((a, b) => b.cx - a.cx);
  const columns = groupByAxis(byRight, colTol, (b) => b.cx);

  return columns
    .toSorted((a, b) => b.center - a.center)
    .flatMap((col) => col.items.toSorted((a, b) => a.y1 - b.y1));
}

function sortHorizontalLeaf(lines: readonly DetectedBox[]): readonly DetectedBox[] {
  const medianH = median(
    lines.map((l) => l.h),
    20,
  );
  const rowTol = Math.max(8, medianH * 0.55);
  const byTop = lines.toSorted((a, b) => a.cy - b.cy);
  const rows = groupByAxis(byTop, rowTol, (b) => b.cy);

  return rows
    .toSorted((a, b) => a.center - b.center)
    .flatMap((row) => row.items.toSorted((a, b) => a.x1 - b.x1));
}

function sortLeafBlock(
  lines: readonly DetectedBox[],
  isVerticalBlock: boolean,
): readonly DetectedBox[] {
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
): readonly (readonly DetectedBox[])[] {
  if (boxes.length <= 1 || depth >= MAX_XY_CUT_DEPTH) {
    return [sortLeafBlock(boxes, isVerticalBlock)];
  }

  return maybe(
    [sortLeafBlock(boxes, isVerticalBlock)],
    (split) => {
      const first = boxes.filter((box) => (split.axis === "x" ? box.cx : box.cy) < split.pos);
      const second = boxes.filter((box) => (split.axis === "x" ? box.cx : box.cy) >= split.pos);

      if (first.length === 0 || second.length === 0) {
        return [sortLeafBlock(boxes, isVerticalBlock)];
      }

      // 縦書きの X 分割は右ブロック（second）→左ブロック（first）の順で読む
      const [leftGroup, rightGroup]: readonly [readonly DetectedBox[], readonly DetectedBox[]] =
        split.axis === "x" && isVerticalBlock ? [second, first] : [first, second];
      return [
        ...splitXyCutBlocks(leftGroup, charSize, isVerticalBlock, depth + 1),
        ...splitXyCutBlocks(rightGroup, charSize, isVerticalBlock, depth + 1),
      ];
    },
    chooseSplitAxis(
      findLargestGap(boxes, "x"),
      findLargestGap(boxes, "y"),
      charSize,
      isVerticalBlock,
    ),
  );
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
): { readonly lines: readonly OrderedLine[]; readonly isVerticalBlock: boolean } {
  if (lines.length === 0) {
    return { lines: [], isVerticalBlock: dirMode === "v" };
  }

  const isVerticalBlock = resolveBlockVertical(lines, dirMode);

  const charSize = median(
    lines.map((l) => (isVerticalBlock ? l.w : l.h)),
    20,
  );
  const blocks = splitXyCutBlocks(lines, charSize, isVerticalBlock, 0);

  const ordered: readonly OrderedLine[] = blocks.flatMap((block, blockId) =>
    block.map((box) => ({
      box,
      blockId,
      isVertical: resolveLineVertical(box, dirMode, isVerticalBlock),
    })),
  );
  return { lines: ordered, isVerticalBlock };
}
