import { parseSync } from "oxc-parser";
import { describe, expect, it } from "vitest";
import { checkNoTypeCasts } from "./casts.mjs";

function parse(rel, code) {
  return { rel, program: parseSync(rel, code, { sourceType: "module" }).program };
}

const MODEL = "src/entities/x/model/a.ts";
const castErrors = (code) => checkNoTypeCasts([parse(MODEL, code)]);

describe("algebra/casts.mjs", () => {
  it("catches a type cast", () => {
    expect(checkNoTypeCasts([parse("src/a.ts", "const x = 1 as unknown;")]).length).toBe(1);
  });

  it("stale exception detection: reports when an exempted file has zero violations", () => {
    const cleanExempt = parse("src/shared/model/brand.ts", "export const x = 1;");
    const errs = checkNoTypeCasts([cleanExempt]);
    expect(errs.some((e) => e.includes("stale exception"))).toBe(true);
  });

  it("rejects any-returning calls unless bound as unknown", () => {
    for (const code of [
      "const clip: Clip = JSON.parse(raw);",
      "const clip = JSON.parse(raw);",
      "const clip: Clip = await response.json();",
      "save(JSON.parse(raw));",
    ]) {
      expect(castErrors(code), code).toHaveLength(1);
    }
    expect(castErrors("const parsed: unknown = JSON.parse(raw);")).toEqual([]);
    expect(castErrors("const parsed: unknown = await response.json();")).toEqual([]);
  });
});
