import { fromUndefined, maybe, type Maybe } from "../../../../shared/model";
import type { RecognizedLine } from "../../model/types";
import { sanitizeOcrText } from "./sanitize";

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
): number[] {
  const gaps: number[] = [];
  for (let i = 1; i < blockLines.length; i++) {
    const prev = blockLines[i - 1]?.box;
    const curr = blockLines[i]?.box;
    if (!prev || !curr) {
      continue;
    }
    const gap = isVertical ? prev.x1 - curr.x2 : curr.y1 - prev.y2;
    if (gap > -charSize * 0.3) {
      gaps.push(Math.max(0, gap));
    }
  }
  return gaps;
}

function computeBlockMetrics(blockLines: readonly RecognizedLine[]): BlockMetrics {
  const isVertical = blockLines[0]?.isVertical ?? false;
  const charSize = median(
    blockLines.map((l) => (isVertical ? l.box.w : l.box.h)),
    20,
  );

  const bodyLines = blockLines.filter((l) => isBodyLineClass(l.box.className));
  const refLines = bodyLines.length >= 2 ? bodyLines : blockLines;

  let blockStart = Infinity;
  let blockEnd = -Infinity;
  for (const line of refLines) {
    const start = isVertical ? line.box.y1 : line.box.x1;
    const end = isVertical ? line.box.y2 : line.box.x2;
    if (start < blockStart) {
      blockStart = start;
    }
    if (end > blockEnd) {
      blockEnd = end;
    }
  }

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

function buildMetricsByBlock(lines: readonly RecognizedLine[]): Map<number, BlockMetrics> {
  const byBlock = new Map<number, RecognizedLine[]>();
  for (const line of lines) {
    const list = byBlock.get(line.blockId);
    if (list) {
      list.push(line);
    } else {
      byBlock.set(line.blockId, [line]);
    }
  }

  const metricsByBlock = new Map<number, BlockMetrics>();
  for (const [blockId, list] of byBlock.entries()) {
    if (list.length >= 2) {
      metricsByBlock.set(blockId, computeBlockMetrics(list));
    }
  }
  return metricsByBlock;
}

export function formatRecognizedLines(rawLines: readonly RecognizedLine[]): string {
  const cleaned: RecognizedLine[] = [];
  for (const line of rawLines) {
    const text = sanitizeOcrText(line.text).replace(JP_SPACE_RE, "$1").trim();
    if (text) {
      cleaned.push({ ...line, text });
    }
  }
  const firstLine = cleaned[0];
  if (!firstLine) {
    return "";
  }
  if (cleaned.length === 1) {
    return firstLine.text;
  }

  const metricsByBlock = buildMetricsByBlock(cleaned);
  const paragraphs: string[] = [firstLine.text];
  for (let i = 1; i < cleaned.length; i++) {
    const prev = cleaned[i - 1];
    const curr = cleaned[i];
    if (!prev || !curr) {
      continue;
    }
    if (shouldKeepLineBreak(prev, curr, fromUndefined(metricsByBlock.get(curr.blockId)))) {
      paragraphs.push(curr.text);
    } else {
      const lastIdx = paragraphs.length - 1;
      paragraphs[lastIdx] = joinWrappedLine(paragraphs[lastIdx] ?? "", curr.text);
    }
  }

  return paragraphs.join("\n").trim();
}
