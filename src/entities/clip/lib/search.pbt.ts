import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { asClipId } from "../../../shared/model";
import type { ClipItem } from "../model/clip";
import {
  buildSearchSnippet,
  filterClips,
  findMatchSpans,
  matchesSearchQuery,
  mergeSpans,
  normalizeSearchUnit,
  sliceHighlightSegments,
  tokenizeSearchQuery,
} from "./search";

const arbText = fc.string({ maxLength: 60 });
const arbToken = fc.string({ minLength: 1, maxLength: 8 });
const arbClip = fc
  .record({
    id: fc.uuid(),
    text: arbText,
    createdAt: fc.integer({ min: 0, max: 1_000_000 }),
  })
  .map((r): ClipItem => ({
    id: asClipId(r.id),
    text: r.text,
    thumb: "",
    createdAt: r.createdAt,
  }));

describe("clip search algebraic laws (PBT)", () => {
  it("normalizeSearchUnit is idempotent: N(N(x)) === N(x)", () => {
    fc.assert(
      fc.property(arbText, (text) => {
        const once = normalizeSearchUnit(text);
        expect(normalizeSearchUnit(once)).toBe(once);
      }),
    );
  });

  it("Galois connection laws: identity, antitonicity, commutativity, idempotence, subsequence", () => {
    fc.assert(
      fc.property(fc.array(arbClip, { maxLength: 20 }), arbToken, arbToken, (clips, t1, t2) => {
        // Identity: empty / whitespace query preserves all items
        expect(filterClips(clips, "")).toEqual(clips);
        expect(filterClips(clips, "   \u3000\t ")).toEqual(clips);

        const q1 = t1;
        const q12 = `${t1} ${t2}`;
        const q21 = `${t2} ${t1}`;
        const q11 = `${t1} ${t1}`;

        const r1 = filterClips(clips, q1);
        const r12 = filterClips(clips, q12);
        const r21 = filterClips(clips, q21);
        const r11 = filterClips(clips, q11);

        // Antitonicity: adding tokens only narrows the result set
        const ids1 = new Set(r1.map((c) => c.id));
        for (const item of r12) {
          expect(ids1.has(item.id)).toBe(true);
        }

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

  it("mergeSpans forms an idempotent commutative monoid of sorted disjoint intervals", () => {
    const arbSpan = fc
      .tuple(fc.integer({ min: 0, max: 40 }), fc.integer({ min: 0, max: 40 }))
      .map(([a, b]) => ({ start: Math.min(a, b), end: Math.max(a, b) }));

    fc.assert(
      fc.property(fc.array(arbSpan, { maxLength: 12 }), (spans) => {
        const merged = mergeSpans(spans);
        // Idempotent
        expect(mergeSpans(merged)).toEqual(merged);
        // Commutative (reversed input produces identical merged spans)
        expect(mergeSpans(spans.toReversed())).toEqual(merged);
        // Strictly sorted and disjoint
        for (const [i, cur] of merged.entries()) {
          expect(cur.start).toBeLessThan(cur.end);
          const prev = i > 0 ? merged[i - 1] : undefined;
          if (prev) {
            expect(prev.end).toBeLessThan(cur.start);
          }
        }
      }),
    );
  });

  it("Partition Law & Match Equivalence: sliceHighlightSegments reconstructs original text exactly", () => {
    fc.assert(
      fc.property(arbText, arbText, (text, query) => {
        const spans = findMatchSpans(text, query);
        const segments = sliceHighlightSegments(text, spans);
        expect(segments.map((s) => s.text).join("")).toBe(text);

        const hasTokens = tokenizeSearchQuery(query).length > 0;
        if (hasTokens) {
          expect(matchesSearchQuery(text, query)).toBe(spans.length > 0);
          expect(segments.some((s) => s.matched)).toBe(spans.length > 0);
        } else {
          expect(spans).toEqual([]);
        }

        // KWIC snippet text is always a contiguous substring of the original text
        const snippet = buildSearchSnippet(text, spans);
        const snippetText = snippet.segments.map((s) => s.text).join("");
        expect(text.includes(snippetText)).toBe(true);
      }),
    );
  });
});
