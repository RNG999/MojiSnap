import type { ClipItem } from "../model/clip";

export interface TextSpan {
  readonly start: number;
  readonly end: number;
}

export interface HighlightSegment {
  readonly text: string;
  readonly matched: boolean;
}

export interface SearchSnippet {
  readonly prefixEllipsis: boolean;
  readonly suffixEllipsis: boolean;
  readonly segments: readonly HighlightSegment[];
}

interface SearchProjection {
  readonly skeleton: string;
  readonly origStarts: readonly number[];
  readonly origEnds: readonly number[];
}

const GRAPHEME_SEGMENTER = new Intl.Segmenter("ja", { granularity: "grapheme" });
const KATAKANA_START = 0x30a1;
const KATAKANA_END = 0x30f6;
const KATAKANA_TO_HIRAGANA_OFFSET = 0x60;

function foldChar(ch: string): string {
  if (/\s/u.test(ch)) {
    return "";
  }
  const cp = ch.codePointAt(0);
  if (cp !== undefined && cp >= KATAKANA_START && cp <= KATAKANA_END) {
    return String.fromCodePoint(cp - KATAKANA_TO_HIRAGANA_OFFSET);
  }
  return ch;
}

/**
 * 内部照合専用の Skeleton 正規化（UTS #39 の分離原則に従い、表示・コピーには原文を保持する）。
 * NFKC → 小文字化 → カタカナ→ひらがな統一 → 空白/改行除去。
 */
export function normalizeSearchUnit(input: string): string {
  return Array.from(input.normalize("NFKC").toLowerCase(), foldChar).join("");
}

/**
 * 検索クエリを空白（半角・全角・改行）区切りでトークン化し、重複を除いた正規化語列を返す。
 */
export function tokenizeSearchQuery(query: string): readonly string[] {
  const trimmed = query.trim();
  if (!trimmed) {
    return [];
  }
  const normalized = trimmed
    .split(/\s+/u)
    .map(normalizeSearchUnit)
    .filter((token) => token.length > 0);
  return Array.from(new Set(normalized));
}

/**
 * UAX #15 の連結非閉性・NFKC 長さ変動を回避するため、
 * UAX #29 書記素クラスタ単位で Origin-Tracking Skeleton 射影を構築する。
 */
function buildSearchProjection(text: string): SearchProjection {
  const entries = Array.from(GRAPHEME_SEGMENTER.segment(text)).flatMap(({ segment, index }) => {
    const norm = normalizeSearchUnit(segment);
    if (norm.length === 0) {
      return [];
    }
    const end = index + segment.length;
    return Array.from(norm, (ch) => ({ ch, start: index, end }));
  });
  return {
    skeleton: entries.map((e) => e.ch).join(""),
    origStarts: entries.map((e) => e.start),
    origEnds: entries.map((e) => e.end),
  };
}

/**
 * 互いに素な昇順区間列への正規化（冪等可換モノイド / 結合半束）。
 */
export function mergeSpans(spans: readonly TextSpan[]): readonly TextSpan[] {
  const valid = spans
    .filter((s) => s.start < s.end)
    .toSorted((a, b) => (a.start !== b.start ? a.start - b.start : a.end - b.end));

  return valid.reduce<readonly TextSpan[]>((acc, span) => {
    const prev = acc.at(-1);
    if (prev && span.start <= prev.end) {
      return [...acc.slice(0, -1), { start: prev.start, end: Math.max(prev.end, span.end) }];
    }
    return [...acc, span];
  }, []);
}

function collectTokenSpans(proj: SearchProjection, token: string): readonly TextSpan[] {
  const collectFrom = (from: number, acc: readonly TextSpan[]): readonly TextSpan[] => {
    const idx = proj.skeleton.indexOf(token, from);
    if (idx === -1) {
      return acc;
    }
    const start = proj.origStarts[idx];
    const end = proj.origEnds[idx + token.length - 1];
    const nextAcc = start !== undefined && end !== undefined ? [...acc, { start, end }] : acc;
    return collectFrom(idx + 1, nextAcc);
  };
  return collectFrom(0, []);
}

/**
 * クエリに一致する原文上の全区間を返す。
 * AND 検索を満たさない（いずれかのトークンが不一致）または空クエリの場合は空配列。
 */
export function findMatchSpans(text: string, query: string): readonly TextSpan[] {
  const tokens = tokenizeSearchQuery(query);
  if (tokens.length === 0) {
    return [];
  }
  const proj = buildSearchProjection(text);
  const perToken = tokens.map((token) => collectTokenSpans(proj, token));
  if (perToken.some((list) => list.length === 0)) {
    return [];
  }
  return mergeSpans(perToken.flat());
}

/**
 * 反単調 Galois 接続に基づく AND 検索述語。
 */
export function matchesSearchQuery(text: string, query: string): boolean {
  const tokens = tokenizeSearchQuery(query);
  if (tokens.length === 0) {
    return true;
  }
  const proj = buildSearchProjection(text);
  return tokens.every((token) => proj.skeleton.includes(token));
}

export function filterClips(items: readonly ClipItem[], query: string): readonly ClipItem[] {
  const tokens = tokenizeSearchQuery(query);
  if (tokens.length === 0) {
    return items;
  }
  return items.filter((item) => {
    const proj = buildSearchProjection(item.text);
    return tokens.every((token) => proj.skeleton.includes(token));
  });
}

/**
 * 原文をハイライト有無のセグメント列へ完全分割する（Partition Law: join === text）。
 */
export function sliceHighlightSegments(
  text: string,
  spans: readonly TextSpan[],
): readonly HighlightSegment[] {
  if (text.length === 0) {
    return [];
  }
  const clamped = mergeSpans(
    spans.map((s) => ({
      start: Math.max(0, Math.min(text.length, s.start)),
      end: Math.max(0, Math.min(text.length, s.end)),
    })),
  );
  if (clamped.length === 0) {
    return [{ text, matched: false }];
  }

  const { segments, cursor } = clamped.reduce<{
    readonly segments: readonly HighlightSegment[];
    readonly cursor: number;
  }>(
    (acc, { start, end }) => ({
      segments: [
        ...acc.segments,
        ...(start > acc.cursor ? [{ text: text.slice(acc.cursor, start), matched: false }] : []),
        { text: text.slice(start, end), matched: true },
      ],
      cursor: end,
    }),
    { segments: [], cursor: 0 },
  );

  return cursor < text.length
    ? [...segments, { text: text.slice(cursor), matched: false }]
    : segments;
}

/**
 * Query-Biased Snippet (KWIC: Tombros & Sanderson, SIGIR 1998)。
 * 先頭の一致区間を中心に書記素境界で窓を切り出し、ハイライトセグメントを返す。
 */
export function buildSearchSnippet(
  text: string,
  spans: readonly TextSpan[],
  leadGraphemes = 10,
  windowGraphemes = 34,
): SearchSnippet {
  const merged = mergeSpans(spans);
  const first = merged[0];
  if (!first) {
    return {
      prefixEllipsis: false,
      suffixEllipsis: false,
      segments: sliceHighlightSegments(text, []),
    };
  }

  const boundaries = [
    ...Array.from(GRAPHEME_SEGMENTER.segment(text), ({ index }) => index),
    text.length,
  ];
  const matchStartIdx = boundaries.findIndex((b) => b >= first.start);
  const anchorIdx = matchStartIdx === -1 ? 0 : matchStartIdx;
  const winStartIdx = Math.max(0, anchorIdx - leadGraphemes);
  const winEndIdx = Math.min(boundaries.length - 1, winStartIdx + windowGraphemes);

  const winStart = boundaries[winStartIdx] ?? 0;
  const winEnd = boundaries[winEndIdx] ?? text.length;
  const slicedText = text.slice(winStart, winEnd);
  const relativeSpans = merged
    .filter((s) => s.end > winStart && s.start < winEnd)
    .map((s) => ({
      start: Math.max(0, s.start - winStart),
      end: Math.min(slicedText.length, s.end - winStart),
    }));

  return {
    prefixEllipsis: winStart > 0,
    suffixEllipsis: winEnd < text.length,
    segments: sliceHighlightSegments(slicedText, relativeSpans),
  };
}
