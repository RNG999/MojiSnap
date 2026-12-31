import { describe, expect, it } from "vitest";
import { parseModule } from "../shared/ast.mjs";
import { checkWireTestObligation } from "./wiretest.mjs";

const CORE = parseModule(
  "src/shared/model/effect.ts",
  [
    "export type Wire<E> = (op: E) => E;",
    "export function createWire<E>(m: E): Wire<E> { return m; }",
    "export const composeWire = <E>(a: Wire<E>, b: Wire<E>): Wire<E> => a;",
    "export function joinAll<E>(ws: readonly E[]): Wire<E> { return ws[0]; }",
    "export function plain(x: number): number { return x; }",
  ].join("\n"),
);
const obligations = (files, tests) =>
  checkWireTestObligation([CORE, ...files], tests).filter((error) => !error.startsWith(CORE.rel));

const testFile = (code) => parseModule("src/entities/x/model/wire.test.ts", code);

describe("test/wiretest.mjs", () => {
  it("requires co-located test file for modules defining Wire", () => {
    const untestedWire = parseModule(
      "src/entities/x/model/untested.ts",
      "export const w = createWire({});",
    );
    expect(obligations([untestedWire], []).length).toBe(1);
  });

  it("sees a wire however it is defined", () => {
    for (const code of [
      "export const w = composeWire(a, b);",
      "export const w: Wire<A> = x;",
      "export const w = joinAll([a, b]);",
    ]) {
      const errors = obligations([parseModule("src/entities/x/model/w.ts", code)], []);
      expect(
        errors.some((error) => error.includes("w.ts")),
        `${code} -> ${errors}`,
      ).toBe(true);
    }
  });

  it("needs a test that imports the wire and checks something", () => {
    const wire = parseModule("src/entities/x/model/wire.ts", "export const w = createWire({});");
    expect(obligations([wire], [testFile("")])).toHaveLength(1);
    expect(obligations([wire], [testFile('import { w } from "./wire";')])).toHaveLength(1);
    const real = 'import { w } from "./wire"; it("w", () => { expect(w).toBeDefined(); });';
    expect(obligations([wire], [testFile(real)])).toEqual([]);
    const laws = parseModule(
      "src/entities/x/model/wire.pbt.ts",
      'import * as fc from "fast-check"; import { w } from "./wire"; fc.assert(fc.property(arb, (a) => w(a)));',
    );
    expect(obligations([wire], [laws])).toEqual([]);
  });

  it("asks nothing of a module that only calls a function that returns no wire", () => {
    const plain = parseModule("src/entities/x/model/n.ts", "export const n = plain(1);");
    expect(obligations([plain], [])).toEqual([]);
  });
});
