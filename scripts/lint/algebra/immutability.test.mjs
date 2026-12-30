import { parseSync } from "oxc-parser";
import { describe, expect, it } from "vitest";
import { checkImmutability } from "./immutability.mjs";

function parse(rel, code) {
  return { rel, program: parseSync(rel, code, { sourceType: "module" }).program };
}

const MODEL = "src/entities/x/model/a.ts";
const mutationErrors = (code) => checkImmutability([parse(MODEL, code)]);

/** [code, text the reported error must contain] */
const FORBIDDEN = [
  ...["sort", "reverse", "splice", "pop", "shift", "unshift", "push", "fill", "copyWithin"].map(
    (method) => [`xs.${method}(1);`, `.${method}()`],
  ),
  ["Object.assign(a, b);", "Object.assign"],
  ["delete a.b;", '"delete"'],
];

describe("algebra/immutability.mjs", () => {
  it("catches let", () => {
    expect(checkImmutability([parse("src/a.ts", "let x = 1;")]).length).toBe(1);
  });

  it("reports every value it matches on when the code uses it", () => {
    for (const [code, expected] of FORBIDDEN) {
      const errors = mutationErrors(code);
      expect(
        errors.some((error) => error.includes(expected)),
        `${code} -> ${errors}`,
      ).toBe(true);
    }
  });

  it("rejects changing a Map or Set in place", () => {
    for (const method of ["set", "add", "delete", "clear"]) {
      const errors = mutationErrors(`table.${method}(key);`);
      expect(
        errors.some((error) => error.includes(`.${method}()`)),
        method,
      ).toBe(true);
    }
    expect(mutationErrors("const next = new Map([...table, [key, value]]);")).toEqual([]);
  });

  it("leaves chrome.* calls to the io rule", () => {
    expect(mutationErrors("chrome.storage.local.set(items);")).toEqual([]);
    expect(mutationErrors("chromeLike.storage.set(items);")).toHaveLength(1);
  });
});
