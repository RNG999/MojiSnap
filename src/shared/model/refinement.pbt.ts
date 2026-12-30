import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { clampRatio } from "./refinement";

describe("clampRatio (PBT)", () => {
  it("is bounded in [0, 1], monotonic, and idempotent", async () => {
    await fc.assert(
      fc.property(fc.double(), fc.double(), (a, b) => {
        const ca = clampRatio(a);
        expect(ca).toBeGreaterThanOrEqual(0);
        expect(ca).toBeLessThanOrEqual(1);
        expect(clampRatio(ca)).toBe(ca);
        if (Number.isFinite(a) && Number.isFinite(b) && a <= b) {
          expect(ca).toBeLessThanOrEqual(clampRatio(b));
        }
      }),
    );
  });
});
