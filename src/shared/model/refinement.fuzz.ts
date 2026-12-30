import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { isNonEmptyRect } from "./rect";
import { toSafeImageDataUrl } from "./refinement";

describe("refinement guards (Fuzz)", () => {
  it("safely rejects arbitrary unknown inputs", async () => {
    await fc.assert(
      fc.property(fc.anything(), (value) => {
        expect(typeof isNonEmptyRect(value)).toBe("boolean");
        const safeUrl = toSafeImageDataUrl(value);
        if (safeUrl.kind === "just") {
          expect(safeUrl.value.startsWith("data:image/")).toBe(true);
        }
      }),
      { numRuns: 500 },
    );
  });
});
