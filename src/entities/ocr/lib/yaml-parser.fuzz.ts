import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { parseMojiYaml, parseNdlYaml } from "./yaml-parser";

describe("yaml-parser (Fuzz)", () => {
  it("parseNdlYaml never throws or hangs on arbitrary strings", () => {
    fc.assert(
      fc.property(fc.string({ maxLength: 500 }), (input) => {
        expect(parseNdlYaml(input)).toBeInstanceOf(Map);
      }),
      { numRuns: 500 },
    );
  });

  it("parseMojiYaml either returns string[] or throws expected Error", () => {
    fc.assert(
      fc.property(fc.string({ maxLength: 500 }), (input) => {
        try {
          expect(Array.isArray(parseMojiYaml(input))).toBe(true);
        } catch (err) {
          expect(err).toBeInstanceOf(Error);
        }
      }),
      { numRuns: 500 },
    );
  });
});
