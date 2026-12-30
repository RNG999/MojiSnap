import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { sanitizeOcrText } from "./text";

describe("sanitizeOcrText (PBT)", () => {
  it("is idempotent and strips all disallowed control/BiDi chars", async () => {
    await fc.assert(
      fc.property(fc.string(), (raw) => {
        const clean = sanitizeOcrText(raw);
        expect(sanitizeOcrText(clean)).toBe(clean);
        for (const ch of clean) {
          const cp = ch.codePointAt(0) ?? -1;
          expect(cp === 0x09 || cp === 0x0a || cp >= 0x20).toBe(true);
          expect(cp < 0x7f || cp > 0x9f).toBe(true);
          expect(cp < 0x202a || cp > 0x202e).toBe(true);
        }
      }),
    );
  });
});
