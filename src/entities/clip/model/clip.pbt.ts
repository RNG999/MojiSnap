import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { asClipId, toSafeImageDataUrl } from "../../../shared/model";
import { parseClipItems, toStoredClipItems, type ClipItem } from "./clip";

const arbSafeThumb = fc
  .constantFrom(
    "",
    "data:image/jpeg;base64,AA==",
    "data:image/png;base64,iVBORw0KGgo=",
    "data:image/webp;base64,UklGRg==",
  )
  .map(toSafeImageDataUrl);

const arbClipItem: fc.Arbitrary<ClipItem> = fc.record({
  id: fc.string({ minLength: 1, maxLength: 24 }).map((s) => asClipId(s)),
  text: fc.string({ maxLength: 80 }),
  thumb: arbSafeThumb,
  createdAt: fc.integer({ min: 0, max: 2_000_000_000_000 }),
});

const storedWithId = (id: unknown): unknown => [{ id, text: "t", thumb: "", createdAt: 1 }];

describe("parseClipItems Lens laws (PutGet & PutPut idempotence)", () => {
  it("satisfies PutGet round-trip through JSON storage and PutPut idempotence on arbitrary raw data", async () => {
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

  it("drops a stored entry whose id is empty or not a string", () => {
    expect(parseClipItems(storedWithId("a"))).toHaveLength(1);
    expect(parseClipItems(storedWithId(""))).toEqual([]);
    expect(parseClipItems(storedWithId(1))).toEqual([]);
  });
});
