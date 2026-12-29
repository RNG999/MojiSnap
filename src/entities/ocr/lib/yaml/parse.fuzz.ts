import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { parseMojiYaml, parseNdlYaml } from "./parse";

describe("yaml-parser (Fuzz)", () => {
  it("parseNdlYaml never throws or hangs on arbitrary strings", () => {
    fc.assert(
      fc.property(fc.string({ maxLength: 500 }), (input) => {
        expect(parseNdlYaml(input)).toBeInstanceOf(Map);
      }),
      { numRuns: 500 },
    );
  });

  it("parseMojiYaml always returns ok(string[]) or err(string) without throwing", () => {
    fc.assert(
      fc.property(fc.string({ maxLength: 500 }), (input) => {
        const res = parseMojiYaml(input);
        if (res.ok) {
          expect(Array.isArray(res.value)).toBe(true);
        } else {
          expect(typeof res.error).toBe("string");
        }
      }),
      { numRuns: 500 },
    );
  });
});
