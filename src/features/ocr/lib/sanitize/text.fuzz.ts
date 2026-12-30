import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { sanitizeOcrText } from "./text";

describe("sanitizeOcrText (Fuzz)", () => {
  it("handles arbitrary Unicode/surrogate inputs safely", async () => {
    await fc.assert(
      fc.property(fc.string({ unit: "binary", maxLength: 400 }), (input) => {
        const clean = sanitizeOcrText(input);
        expect(typeof clean).toBe("string");
        expect(clean.includes("\r")).toBe(false);
        expect(clean.includes("\u202e")).toBe(false);
      }),
      { numRuns: 500 },
    );
  });
});
