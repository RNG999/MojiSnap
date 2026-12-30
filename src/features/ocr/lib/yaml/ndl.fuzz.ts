import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { parseNdlYaml } from "./ndl";

describe("parseNdlYaml (Fuzz)", () => {
  it("never throws or hangs on arbitrary strings", async () => {
    await fc.assert(
      fc.property(fc.string({ maxLength: 500 }), (input) => {
        expect(parseNdlYaml(input)).toBeInstanceOf(Map);
      }),
      { numRuns: 500 },
    );
  });
});
