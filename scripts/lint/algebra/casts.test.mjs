import { describe, expect, it } from "vitest";
import { parseModule } from "../shared/ast.mjs";
import { checkNoTypeCasts } from "./casts.mjs";

const MODEL = "src/entities/x/model/a.ts";
const castErrors = (code) => checkNoTypeCasts([parseModule(MODEL, code)]);

describe("algebra/casts.mjs", () => {
  it("catches a type cast", () => {
    expect(checkNoTypeCasts([parseModule("src/a.ts", "const x = 1 as unknown;")]).length).toBe(1);
  });

  it("stale exception detection: reports when an exempted file has zero violations", () => {
    const cleanExempt = parseModule("src/shared/model/brand.ts", "export const x = 1;");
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

  it("rejects JSON.parse reached other than by calling it, since its result would go unchecked", () => {
    for (const code of [
      "const all: unknown = texts.map(JSON.parse);",
      "const one: unknown = JSON.parse.call(JSON, raw);",
      "const one: unknown = JSON[name](raw);",
      "const one: unknown = decode(JSON, raw);",
      "const one: unknown = globalThis.JSON['parse'].apply(JSON, [raw]);",
    ]) {
      expect(
        castErrors(code).filter((error) => error.includes("must be called as")),
        code,
      ).not.toEqual([]);
    }
    for (const code of [
      "const text = JSON.stringify(value);",
      "const parsed: unknown = JSON.parse(raw);",
      "function f(JSON) { return texts.map(JSON.parse); }",
      "const known = typeof JSON.parse;",
    ]) {
      expect(castErrors(code), code).toEqual([]);
    }
  });
});
