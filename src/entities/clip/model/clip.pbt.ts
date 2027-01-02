import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { isClipId, nothing, toSafeImageDataUrl } from "../../../shared/model";
import {
  replaceClipText,
  parseClipItems,
  revertClipTextToExtracted,
  toStoredClipItems,
  type ClipItem,
} from "./clip";

const arbSafeThumb = fc
  .constantFrom(
    "",
    "data:image/jpeg;base64,AA==",
    "data:image/png;base64,iVBORw0KGgo=",
    "data:image/webp;base64,UklGRg==",
  )
  .map(toSafeImageDataUrl);

const arbText = fc.string({ maxLength: 80 });

const arbExtractedClip: fc.Arbitrary<ClipItem> = fc.record({
  id: fc.string({ minLength: 1, maxLength: 24 }).filter(isClipId),
  text: arbText,
  thumb: arbSafeThumb,
  createdAt: fc.integer({ min: 0, max: 2_000_000_000_000 }),
  extractedText: fc.constant(nothing()),
});

/** Every clip is a recognized one, edited some number of times. */
const arbClipItem: fc.Arbitrary<ClipItem> = fc
  .tuple(arbExtractedClip, fc.array(arbText, { maxLength: 3 }))
  .map(([item, edits]) => edits.reduce(replaceClipText, item));

const storedWithId = (id: unknown): unknown => [{ id, text: "t", thumb: "", createdAt: 1 }];

describe("parseClipItems and toStoredClipItems", () => {
  it("restore what was stored, and storing what was parsed from any raw data changes nothing", async () => {
    await fc.assert(
      fc.property(fc.array(arbClipItem, { maxLength: 10 }), (items) => {
        const serialized: unknown = JSON.parse(JSON.stringify(toStoredClipItems(items)));
        expect(parseClipItems(serialized)).toEqual(items);
      }),
      { numRuns: 100 },
    );

    await fc.assert(
      fc.property(fc.anything(), (raw) => {
        const once = parseClipItems(raw);
        expect(parseClipItems(toStoredClipItems(once))).toEqual(once);
        for (const item of once) {
          expect(item.thumb.kind === "nothing" || item.thumb.value.startsWith("data:image/")).toBe(
            true,
          );
        }
      }),
      { numRuns: 100 },
    );
  });

  it("reads a clip stored before editing existed as one that was never edited", () => {
    const [item] = parseClipItems(storedWithId("a"));
    expect(item?.extractedText).toEqual(nothing());
  });

  it("drops a stored entry whose id is empty or not a string", () => {
    expect(parseClipItems(storedWithId("a"))).toHaveLength(1);
    expect(parseClipItems(storedWithId(""))).toEqual([]);
    expect(parseClipItems(storedWithId(1))).toEqual([]);
  });
});

describe("replaceClipText and revertClipTextToExtracted", () => {
  it("bring back the recognized text after any edits, and keep it only while the text differs", async () => {
    await fc.assert(
      fc.property(arbExtractedClip, fc.array(arbText, { maxLength: 4 }), (item, edits) => {
        const edited = edits.reduce(replaceClipText, item);
        expect(revertClipTextToExtracted(edited).text).toBe(item.text);
        expect(revertClipTextToExtracted(edited)).toEqual(item);
        expect(edited.extractedText.kind === "just").toBe(edited.text !== item.text);
        expect(replaceClipText(edited, item.text)).toEqual(item);
      }),
      { numRuns: 100 },
    );
  });

  it("change nothing but the text and what is kept of the recognized one", async () => {
    await fc.assert(
      fc.property(arbClipItem, arbText, (item, text) => {
        const { text: editedText, extractedText: _kept, ...rest } = replaceClipText(item, text);
        const { text: _text, extractedText: _was, ...before } = item;
        expect(editedText).toBe(text);
        expect(rest).toEqual(before);
        expect(revertClipTextToExtracted(revertClipTextToExtracted(item))).toEqual(
          revertClipTextToExtracted(item),
        );
      }),
      { numRuns: 100 },
    );
  });
});
