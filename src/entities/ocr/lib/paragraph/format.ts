import { fromUndefined, maybe, type Maybe } from "../../../../shared/model";
import type { RecognizedLine } from "../../model/types";
import { sanitizeOcrText } from "../sanitize/text";

interface BlockMetrics {
  readonly charSize: number;
  readonly blockStart: number;
  readonly blockEnd: number;
  readonly blockSpan: number;
  readonly medianGap: number;
}

const JP_CHAR =
  "[\\p{Script=Han}\\p{Script=Hiragana}\\p{Script=Katakana}ー―〜～、。・「」『』（）【】《》〈〉［］！？…‥]";
const JP_SPACE_RE = new RegExp(`(${JP_CHAR})[ \\t\\u00a0\\u3000]+(?=${JP_CHAR})`, "gu");
const BULLET_START_RE = /^(?:\u3000|[・•●○■□◆◇▶▷※＊*\-–—]\s?|[(（【[]?\d+[)）】\].．、]\s?|[①-⑳])/u;
const DIALOGUE_START_RE = /^[「『]/u;
const SENTENCE_END_RE = /[。！？…」』]$/u;
const SOFT_HYPHEN_END_RE = /[A-Za-z]-$/u;
const LOWER_ASCII_START_RE = /^[a-z]/u;
const ASCII_WORD_END_RE = /[A-Za-z0-9,.;:!?)]$/u;
const ASCII_WORD_START_RE = /^[A-Za-z0-9(]/u;

function median(values: readonly number[], fallback: number): number {
  if (values.length === 0) {
    return fallback;
  }
  const sorted = values.toSorted((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] || fallback;
}

function isBodyLineClass(className?: string): boolean {
  return !className || className === "line_main";
}

function collectLineGaps(
  blockLines: readonly RecognizedLine[],
  isVertical: boolean,
  charSize: number,
): readonly number[] {
  return blockLines.slice(1).flatMap((curr, idx): readonly number[] => {
    const prev = blockLines[idx]?.box;
    if (!prev) {
      return [];
    }
    const gap = isVertical ? prev.x1 - curr.box.x2 : curr.box.y1 - prev.y2;
    return gap > -charSize * 0.3 ? [Math.max(0, gap)] : [];
  });
}

function computeBlockMetrics(blockLines: readonly RecognizedLine[]): BlockMetrics {
  const isVertical = blockLines[0]?.isVertical ?? false;
  const charSize = median(
    blockLines.map((l) => (isVertical ? l.box.w : l.box.h)),
    20,
  );

  const bodyLines = blockLines.filter((l) => isBodyLineClass(l.box.className));
  const refLines = bodyLines.length >= 2 ? bodyLines : blockLines;

  const { blockStart, blockEnd } = refLines.reduce(
    (acc, line) => {
      const start = isVertical ? line.box.y1 : line.box.x1;
      const end = isVertical ? line.box.y2 : line.box.x2;
      return {
        blockStart: Math.min(acc.blockStart, start),
        blockEnd: Math.max(acc.blockEnd, end),
      };
    },
    { blockStart: Infinity, blockEnd: -Infinity },
  );

  const gaps = collectLineGaps(blockLines, isVertical, charSize);

  return {
    charSize,
    blockStart,
    blockEnd,
    blockSpan: Math.max(0, blockEnd - blockStart),
    medianGap: Math.max(2, median(gaps, charSize * 0.45)),
  };
}

function hasShortTrailingLineBreak(
  prev: RecognizedLine,
  curr: RecognizedLine,
  metrics: BlockMetrics,
): boolean {
  const { charSize, blockEnd, blockSpan } = metrics;
  if (blockSpan < charSize * 6) {
    return false;
  }
  const prevEnd = prev.isVertical ? prev.box.y2 : prev.box.x2;
  const trailingMargin = blockEnd - prevEnd;
  if (trailingMargin >= charSize * 1.8) {
    return true;
  }
  if (SENTENCE_END_RE.test(prev.text) && trailingMargin >= charSize * 0.85) {
    return true;
  }
  return (
    DIALOGUE_START_RE.test(curr.text) &&
    (SENTENCE_END_RE.test(prev.text) || trailingMargin >= charSize * 0.8)
  );
}

function shouldKeepLineBreak(
  prev: RecognizedLine,
  curr: RecognizedLine,
  metrics: Maybe<BlockMetrics>,
): boolean {
  if (prev.blockId !== curr.blockId || prev.isVertical !== curr.isVertical) {
    return true;
  }
  if (!isBodyLineClass(prev.box.className) || !isBodyLineClass(curr.box.className)) {
    return true;
  }
  return maybe(
    true,
    (m) => {
      const { charSize, blockStart, medianGap } = m;
      const gap = prev.isVertical ? prev.box.x1 - curr.box.x2 : curr.box.y1 - prev.box.y2;

      if (gap > Math.max(charSize * 0.9, medianGap * 1.45) || gap < -charSize * 0.5) {
        return true;
      }
      if (BULLET_START_RE.test(curr.text)) {
        return true;
      }
      const currStart = curr.isVertical ? curr.box.y1 : curr.box.x1;
      if (currStart - blockStart >= charSize * 0.65) {
        return true;
      }

      return hasShortTrailingLineBreak(prev, curr, m);
    },
    metrics,
  );
}

function joinWrappedLine(acc: string, next: string): string {
  if (SOFT_HYPHEN_END_RE.test(acc) && LOWER_ASCII_START_RE.test(next)) {
    return acc.slice(0, -1) + next;
  }
  if (ASCII_WORD_END_RE.test(acc) && ASCII_WORD_START_RE.test(next)) {
    return `${acc} ${next}`;
  }
  return acc + next;
}

function buildMetricsByBlock(lines: readonly RecognizedLine[]): ReadonlyMap<number, BlockMetrics> {
  const grouped = lines.reduce<ReadonlyMap<number, readonly RecognizedLine[]>>((acc, line) => {
    const existing = acc.get(line.blockId) ?? [];
    return new Map([...acc, [line.blockId, [...existing, line]]]);
  }, new Map());

  return new Map(
    [...grouped.entries()]
      .filter(([, list]) => list.length >= 2)
      .map(([blockId, list]) => [blockId, computeBlockMetrics(list)] as const),
  );
}

export function formatRecognizedLines(rawLines: readonly RecognizedLine[]): string {
  const cleaned: readonly RecognizedLine[] = rawLines.flatMap((line): readonly RecognizedLine[] => {
    const text = sanitizeOcrText(line.text).replace(JP_SPACE_RE, "$1").trim();
    return text ? [{ ...line, text }] : [];
  });
  const firstLine = cleaned[0];
  if (!firstLine) {
    return "";
  }
  if (cleaned.length === 1) {
    return firstLine.text;
  }

  const metricsByBlock = buildMetricsByBlock(cleaned);
  const paragraphs = cleaned.slice(1).reduce<readonly string[]>(
    (acc, curr, idx) => {
      const prev = cleaned[idx];
      if (!prev) {
        return acc;
      }
      if (shouldKeepLineBreak(prev, curr, fromUndefined(metricsByBlock.get(curr.blockId)))) {
        return [...acc, curr.text];
      }
      const head = acc.slice(0, -1);
      const last = acc[acc.length - 1] ?? "";
      return [...head, joinWrappedLine(last, curr.text)];
    },
    [firstLine.text],
  );

  return paragraphs.join("\n").trim();
}
