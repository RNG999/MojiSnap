import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { asClipId } from "../../../shared/model";
import { parseClipItems, type ClipItem } from "./clip";

const arbSafeThumb = fc.constantFrom(
  "",
  "data:image/jpeg;base64,AA==",
  "data:image/png;base64,iVBORw0KGgo=",
  "data:image/webp;base64,UklGRg==",
);

const arbClipItem: fc.Arbitrary<ClipItem> = fc.record({
  id: fc.string({ minLength: 1, maxLength: 24 }).map((s) => asClipId(s)),
  text: fc.string({ maxLength: 80 }),
  thumb: arbSafeThumb,
  createdAt: fc.integer({ min: 0, max: 2_000_000_000_000 }),
});

describe("parseClipItems Lens laws (PutGet & PutPut idempotence)", () => {
  it("satisfies PutGet round-trip through JSON storage and PutPut idempotence on arbitrary raw data", async () => {
    await fc.assert(
      fc.property(fc.array(arbClipItem, { maxLength: 10 }), (items) => {
        const serialized: unknown = JSON.parse(JSON.stringify(items));
        expect(parseClipItems(serialized)).toEqual(items);
      }),
      { numRuns: 100 },
    );

    await fc.assert(
      fc.property(fc.anything(), (raw) => {
        const once = parseClipItems(raw);
        expect(parseClipItems(once)).toEqual(once);
        for (const item of once) {
          expect(item.thumb === "" || item.thumb.startsWith("data:image/")).toBe(true);
        }
      }),
      { numRuns: 100 },
    );
  });
});
