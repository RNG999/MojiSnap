import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { isValidRect } from "./rect";
import { toSafeImageDataUrl } from "./refinement";

describe("refinement guards (Fuzz)", () => {
  it("safely rejects arbitrary unknown inputs", async () => {
    await fc.assert(
      fc.property(fc.anything(), (value) => {
        expect(typeof isValidRect(value)).toBe("boolean");
        const safeUrl = toSafeImageDataUrl(value);
        expect(typeof safeUrl).toBe("string");
        if (safeUrl !== "") {
          expect(safeUrl.startsWith("data:image/")).toBe(true);
        }
      }),
      { numRuns: 500 },
    );
  });
});
