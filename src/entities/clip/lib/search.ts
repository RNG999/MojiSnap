import type { ClipItem } from "../model/clip";

export interface TextSpan {
  readonly start: number;
  readonly end: number;
}

export interface HighlightSegment {
  readonly text: string;
  readonly matched: boolean;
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
  const normalized = query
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
    const end = index + segment.length;
    // UTF-16 コード単位ごとに原文スパンを対応付け、サロゲートペア（𠮷・𠮟・絵文字等）でも
    // skeleton.length === origStarts.length === origEnds.length を厳密に保つ
    return Array.from({ length: norm.length }, (_, offset) => ({
      cu: norm.charAt(offset),
      start: index,
      end,
    }));
  });
  return {
    skeleton: entries.map((e) => e.cu).join(""),
    origStarts: entries.map((e) => e.start),
    origEnds: entries.map((e) => e.end),
  };
}

/**
 * 互いに素な昇順区間列への正規化（冪等可換モノイド / 結合半束）。
 */
export function mergeSpans(spans: readonly TextSpan[]): readonly TextSpan[] {
  const valid = spans.filter((s) => s.start < s.end).toSorted((a, b) => a.start - b.start);

  return valid.reduce<readonly TextSpan[]>((acc, span) => {
    const prev = acc.at(-1);
    if (prev && span.start <= prev.end) {
      return [...acc.slice(0, -1), { start: prev.start, end: Math.max(prev.end, span.end) }];
    }
    return [...acc, span];
  }, []);
}

function escapeRegExp(literal: string): string {
  return literal.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
}

function collectTokenSpans(proj: SearchProjection, token: string): readonly TextSpan[] {
  const re = new RegExp(`(?=(${escapeRegExp(token)}))`, "gu");
  return Array.from(proj.skeleton.matchAll(re)).flatMap((match) => {
    const idx = match.index;
    const start = proj.origStarts[idx];
    const end = proj.origEnds[idx + token.length - 1];
    return start !== undefined && end !== undefined ? [{ start, end }] : [];
  });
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

function matchesTokens(text: string, tokens: readonly string[]): boolean {
  const proj = buildSearchProjection(text);
  return tokens.every((token) => proj.skeleton.includes(token));
}

/**
 * 反単調 Galois 接続に基づく AND 検索述語。
 */
export function matchesSearchQuery(text: string, query: string): boolean {
  const tokens = tokenizeSearchQuery(query);
  return tokens.length === 0 || matchesTokens(text, tokens);
}

export function filterClips(items: readonly ClipItem[], query: string): readonly ClipItem[] {
  const tokens = tokenizeSearchQuery(query);
  return tokens.length === 0 ? items : items.filter((item) => matchesTokens(item.text, tokens));
}

export function getVisibleClips(items: readonly ClipItem[], query: string): readonly ClipItem[] {
  const ordered = items.toSorted((a, b) => a.createdAt - b.createdAt);
  return filterClips(ordered, query);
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
