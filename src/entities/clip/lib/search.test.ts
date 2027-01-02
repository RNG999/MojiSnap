import { describe, expect, it } from "vitest";
import { asClipId, nothing, type ClipId } from "../../../shared/model";
import type { ClipItem } from "../model/clip";
import {
  filterClips,
  findMatchSpans,
  mergeSpans,
  normalizeSearchUnit,
  sliceHighlightSegments,
  tokenizeSearchQuery,
} from "./search";

function createClip(id: ClipId, text: string, createdAt = 1000): ClipItem {
  return { id, text, thumb: nothing(), createdAt, extractedText: nothing() };
}

function matchesSearchQuery(text: string, query: string): boolean {
  return filterClips([createClip(asClipId("probe"), text)], query).length === 1;
}

describe("clip search engine", () => {
  it("normalizes NFKC, case, katakana-to-hiragana, and strips whitespace", () => {
    expect(normalizeSearchUnit("ＡＢＣ１２３")).toBe("abc123");
    expect(normalizeSearchUnit("カタカナ")).toBe("かたかな");
    expect(normalizeSearchUnit("ｶﾞｷﾞｸﾞ")).toBe("がぎぐ");
    expect(normalizeSearchUnit("か\u3099")).toBe("が");
    expect(normalizeSearchUnit("日本語\n  テスト")).toBe("日本語てすと");
  });

  it("tokenizes queries on half-width and full-width spaces and deduplicates", () => {
    expect(tokenizeSearchQuery("   \u3000\n ")).toEqual([]);
    expect(tokenizeSearchQuery("猫\u3000名前  猫")).toEqual(["猫", "名前"]);
  });

  it("matches across OCR newline splits, width differences, and kana variants", () => {
    expect(matchesSearchQuery("吾輩は\n猫である", "吾輩は猫")).toBe(true);
    expect(matchesSearchQuery("ＭｏｊｉＳｎａｐ 2.1", "mojisnap 2.1")).toBe(true);
    expect(matchesSearchQuery("ダーク背景テスト", "だーく てすと")).toBe(true);
    expect(matchesSearchQuery("か\u3099いこく", "ガイコク")).toBe(true);
    expect(matchesSearchQuery("吾輩は猫である", "猫 犬")).toBe(false);
  });

  it("tracks exact original spans even when NFKC expands or contracts character length", () => {
    // ㈱ -> (株) (1 char -> 3 chars), ﬃ -> ffi (1 char -> 3 chars), か\u3099 -> が (2 chars -> 1 char)
    const text = "㈱テスト ﬃ か\u3099いこく";
    const spans = findMatchSpans(text, "株 ffi が");
    const segments = sliceHighlightSegments(text, spans);
    expect(segments.map((s) => s.text).join("")).toBe(text);
    expect(segments.filter((s) => s.matched).map((s) => s.text)).toEqual(["㈱", "ﬃ", "か\u3099"]);
  });

  it("tracks exact UTF-16 spans across astral surrogate-pair characters (𠮷, 𠮟, emoji)", () => {
    const text = "𠮷野家で𠮟られた😀テスト";
    const spans = findMatchSpans(text, "野家 𠮟 てすと");
    const segments = sliceHighlightSegments(text, spans);
    expect(segments.map((s) => s.text).join("")).toBe(text);
    expect(segments.filter((s) => s.matched).map((s) => s.text)).toEqual(["野家", "𠮟", "テスト"]);
  });

  it("returns empty spans when query is empty or any AND token misses", () => {
    expect(findMatchSpans("吾輩は猫である", "")).toEqual([]);
    expect(findMatchSpans("吾輩は猫である", "猫 存在しない")).toEqual([]);
  });

  it("treats regex metacharacters in queries as literals and produces exact boundary segments", () => {
    expect(findMatchSpans("ver 1a5", "1.5")).toEqual([]);
    expect(findMatchSpans("ver 1.5 [a+b]", "1.5 [a+b]")).toEqual([
      { start: 4, end: 7 },
      { start: 8, end: 13 },
    ]);

    expect(sliceHighlightSegments("", [{ start: 0, end: 1 }])).toEqual([]);
    expect(sliceHighlightSegments("abc", [])).toEqual([{ text: "abc", matched: false }]);
    expect(sliceHighlightSegments("abc", [{ start: 0, end: 3 }])).toEqual([
      { text: "abc", matched: true },
    ]);
    expect(
      sliceHighlightSegments("abcdef", [
        { start: 0, end: 2 },
        { start: 4, end: 6 },
      ]),
    ).toEqual([
      { text: "ab", matched: true },
      { text: "cd", matched: false },
      { text: "ef", matched: true },
    ]);
  });

  it("merges overlapping and adjacent spans into sorted disjoint spans", () => {
    expect(
      mergeSpans([
        { start: 5, end: 8 },
        { start: 1, end: 3 },
        { start: 3, end: 6 },
        { start: 2, end: 2 },
      ]),
    ).toEqual([{ start: 1, end: 8 }]);
  });

  it("filters clips preserving original order", () => {
    const items = [
      createClip(asClipId("1"), "最初のメモ", 100),
      createClip(asClipId("2"), "吾輩は猫である", 200),
      createClip(asClipId("3"), "ネコと犬", 300),
    ];
    expect(filterClips(items, "")).toBe(items);
    expect(filterClips(items, "ねこ").map((c) => c.id)).toEqual(["3"]);
    expect(filterClips(items, "メモ").map((c) => c.id)).toEqual(["1"]);
  });
});
