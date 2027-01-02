import { describe, expect, it } from "vitest";
import { parseModule } from "../shared/ast.mjs";
import { checkImmutability } from "./immutability.mjs";

const MODEL = "src/entities/x/model/a.ts";
const mutationErrors = (code) => checkImmutability([parseModule(MODEL, code)]);

const FORBIDDEN = [
  ...["sort", "reverse", "splice", "pop", "shift", "unshift", "push", "fill", "copyWithin"].map(
    (method) => [`xs.${method}(1);`, `.${method}()`],
  ),
  ["Object.assign(a, b);", "Object.assign"],
  ["parts.reduce(Object.assign, {});", "Object.assign"],
  ["Object['assign'](a, b);", "Object.assign"],
  ["Object[name](a, b);", "Object.assign"],
  ["Object.assign.call(Object, a, b);", "Object.assign"],
  ["merge(Object, a, b);", "Object.assign"],
  ["delete a.b;", '"delete"'],
  ["type Writable<T> = { -readonly [K in keyof T]: T[K] };", '"-readonly"'],
];

describe("algebra/immutability.mjs", () => {
  it("catches let", () => {
    expect(checkImmutability([parseModule("src/a.ts", "let x = 1;")]).length).toBe(1);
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

  it("leaves the other uses of Object alone", () => {
    for (const code of [
      "const keys = Object.keys(a);",
      "const boxed = Object(value) !== value;",
      "const own = a instanceof Object;",
      "function f(Object) { Object.assign(a, b); }",
    ]) {
      expect(
        mutationErrors(code).filter((error) => error.includes("Object.assign")),
        code,
      ).toEqual([]);
    }
  });
});
