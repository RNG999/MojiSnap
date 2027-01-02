import { describe, expect, it } from "vitest";
import * as fc from "fast-check";
import { findChangedSpan } from "./changedSpan";

const arbText = fc.string({ unit: "grapheme", maxLength: 12 });

describe("findChangedSpan", () => {
  it("leaves outside the span only text that starts and ends the earlier text, and never marks all of a text", async () => {
    await fc.assert(
      fc.asyncProperty(arbText, arbText, async (before, after) => {
        for (const span of findChangedSpan(before, after)) {
          expect(before.startsWith(after.slice(0, span.start))).toBe(true);
          expect(before.endsWith(after.slice(span.end))).toBe(true);
          expect(span.end - span.start).toBeLessThan(after.length);
        }
      }),
    );
  });

  it("marks nothing in a text that shares neither start nor end with the earlier one", () => {
    expect(findChangedSpan("recognized", "another text")).toEqual([]);
  });

  it("marks nothing when the texts are equal or text was only taken out", async () => {
    await fc.assert(
      fc.asyncProperty(arbText, arbText, arbText, async (head, cut, tail) => {
        expect(findChangedSpan(head + tail, head + tail)).toEqual([]);
        expect(findChangedSpan(head + cut + tail, head + tail)).toEqual([]);
      }),
    );
  });

  it("marks no more than the text that was put in", async () => {
    await fc.assert(
      fc.asyncProperty(arbText, arbText, arbText, async (head, put, tail) => {
        const [span = { start: 0, end: 0 }] = findChangedSpan(head + tail, head + put + tail);
        expect(span.end - span.start).toBeLessThanOrEqual(put.length);
      }),
    );
  });

  it("never cuts a character that takes two code units in half", () => {
    expect(findChangedSpan("a😀b", "a😁b")).toEqual([{ start: 1, end: 3 }]);
  });
});
