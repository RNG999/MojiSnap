import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { asClipId, isClipId, nothing } from "../../../shared/model";
import type { ClipItem } from "../model/clip";
import {
  filterClips,
  findMatchSpans,
  mergeSpans,
  normalizeSearchUnit,
  sliceHighlightSegments,
  tokenizeSearchQuery,
  type TextSpan,
} from "./search";

const UNICODE_ATOMS = [
  "a",
  "A",
  "Ａ",
  "1",
  "１",
  " ",
  "\u3000",
  "\n",
  "あ",
  "ア",
  "か\u3099",
  "が",
  "ガ",
  "ｶﾞ",
  "猫",
  "犬",
  "㈱",
  "½",
  "ﬃ",
  "𠮷",
  "𠮟",
  "😀",
] as const;

const arbUnicodeText = fc
  .array(fc.constantFrom(...UNICODE_ATOMS), { maxLength: 24 })
  .map((parts) => parts.join(""));

const arbToken = fc
  .array(fc.constantFrom(...UNICODE_ATOMS), { minLength: 1, maxLength: 5 })
  .map((parts) => parts.join(""));

const arbClip = fc
  .record({
    id: fc.uuid().filter(isClipId),
    text: arbUnicodeText,
    createdAt: fc.integer({ min: 0, max: 1_000_000 }),
  })
  .map((r): ClipItem => ({
    id: r.id,
    text: r.text,
    thumb: nothing(),
    createdAt: r.createdAt,
    extractedText: nothing(),
  }));

const arbSpan: fc.Arbitrary<TextSpan> = fc
  .tuple(fc.integer({ min: 0, max: 40 }), fc.integer({ min: 0, max: 40 }))
  .map(([a, b]) => ({ start: Math.min(a, b), end: Math.max(a, b) }));

const joinSpans = (a: readonly TextSpan[], b: readonly TextSpan[]): readonly TextSpan[] =>
  mergeSpans([...a, ...b]);

describe("clip search algebraic laws (PBT)", () => {
  it("normalizeSearchUnit is idempotent across NFKC, kana, combining marks, and astral chars", async () => {
    await fc.assert(
      fc.property(arbUnicodeText, (text) => {
        const once = normalizeSearchUnit(text);
        expect(normalizeSearchUnit(once)).toBe(once);
      }),
    );
  });

  it("AND search: no word keeps all; two words keep exactly what each keeps; word order and repeats do not matter; item order is kept", async () => {
    await fc.assert(
      fc.property(fc.array(arbClip, { maxLength: 20 }), arbToken, arbToken, (clips, t1, t2) => {
        // Identity: empty / whitespace query preserves all items
        expect(filterClips(clips, "")).toEqual(clips);
        expect(filterClips(clips, "   \u3000\t ")).toEqual(clips);

        const r1 = filterClips(clips, t1);
        const r2 = filterClips(clips, t2);
        const r12 = filterClips(clips, `${t1} ${t2}`);
        const r21 = filterClips(clips, `${t2} ${t1}`);
        const r11 = filterClips(clips, `${t1} ${t1}`);

        // found(T1 ∪ T2) === found(T1) ∩ found(T2)
        const ids2 = new Set(r2.map((c) => c.id));
        const expectedIntersection = r1.filter((c) => ids2.has(c.id)).map((c) => c.id);
        expect(r12.map((c) => c.id)).toEqual(expectedIntersection);

        // Commutativity & Idempotence
        expect(r12.map((c) => c.id)).toEqual(r21.map((c) => c.id));
        expect(r11.map((c) => c.id)).toEqual(r1.map((c) => c.id));

        // Subsequence preservation (stable order)
        let cursor = 0;
        for (const item of r12) {
          while (cursor < clips.length && clips[cursor]?.id !== item.id) {
            cursor += 1;
          }
          expect(cursor).toBeLessThan(clips.length);
          cursor += 1;
        }
      }),
    );
  });

  it("mergeSpans forms a bounded join-semilattice (identity, associativity, commutativity, idempotence)", async () => {
    const arbSpans = fc.array(arbSpan, { maxLength: 8 });
    await fc.assert(
      fc.property(arbSpans, arbSpans, arbSpans, (a, b, c) => {
        const ma = mergeSpans(a);
        // Identity: A ⊔ ∅ = A = ∅ ⊔ A
        expect(joinSpans(ma, [])).toEqual(ma);
        expect(joinSpans([], ma)).toEqual(ma);
        // Idempotence: A ⊔ A = A
        expect(joinSpans(ma, ma)).toEqual(ma);
        // Commutativity: A ⊔ B = B ⊔ A
        expect(joinSpans(a, b)).toEqual(joinSpans(b, a));
        // Associativity: (A ⊔ B) ⊔ C = A ⊔ (B ⊔ C)
        expect(joinSpans(joinSpans(a, b), c)).toEqual(joinSpans(a, joinSpans(b, c)));

        // Strictly sorted and disjoint canonical representatives
        for (const [i, cur] of ma.entries()) {
          expect(cur.start).toBeLessThan(cur.end);
          const prev = i > 0 ? ma[i - 1] : undefined;
          if (prev) {
            expect(prev.end).toBeLessThan(cur.start);
          }
        }
      }),
    );
  });

  it("Partition Law & Match Equivalence across full Unicode (NFKC expansion, NFD, astral surrogate pairs)", async () => {
    await fc.assert(
      fc.property(arbUnicodeText, arbToken, (text, query) => {
        const spans = findMatchSpans(text, query);
        const segments = sliceHighlightSegments(text, spans);
        expect(segments.map((s) => s.text).join("")).toBe(text);

        // Strict non-empty alternating partition: no empty/corrupt segments, no adjacent same-flag runs
        if (text.length === 0) {
          expect(segments).toEqual([]);
        }
        for (const [i, seg] of segments.entries()) {
          expect(typeof seg.text).toBe("string");
          expect(seg.text.length).toBeGreaterThan(0);
          expect(() => encodeURIComponent(seg.text)).not.toThrow();
          if (i > 0) {
            expect(segments[i - 1]?.matched).not.toBe(seg.matched);
          }
        }

        const hasTokens = tokenizeSearchQuery(query).length > 0;
        if (hasTokens) {
          const probe = {
            id: asClipId("probe"),
            text,
            thumb: nothing(),
            createdAt: 0,
            extractedText: nothing(),
          };
          expect(filterClips([probe], query).length === 1).toBe(spans.length > 0);
          expect(segments.some((s) => s.matched)).toBe(spans.length > 0);
        } else {
          expect(spans).toEqual([]);
        }
      }),
    );
  });
});
