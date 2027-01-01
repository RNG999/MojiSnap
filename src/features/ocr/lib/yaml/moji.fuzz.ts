import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { parseMojiYaml } from "./moji";

describe("parseMojiYaml (Fuzz)", () => {
  it("always returns ok(string[]) or err(string) without throwing", async () => {
    await fc.assert(
      fc.property(fc.string({ maxLength: 500 }), (input) => {
        const result = parseMojiYaml(input);
        if (result.ok) {
          expect(Array.isArray(result.value)).toBe(true);
        } else {
          expect(typeof result.error).toBe("string");
        }
      }),
      { numRuns: 500 },
    );
  });
});
