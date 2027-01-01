import { describe, expect, it } from "vitest";
import { parseModule } from "../shared/ast.mjs";
import { checkNoDiscardedEffects } from "./discard.mjs";

const MODEL = "src/entities/x/model/a.ts";

describe("effect/discard.mjs", () => {
  it("catches standalone discarded Freer calls, allows returned/bound calls", () => {
    const bad = parseModule("src/entities/x/model/a.ts", 'ocrPerform({ kind: "CheckAbort" });');
    const good = parseModule(
      "src/entities/x/model/b.ts",
      'export const p = () => ocrPerform({ kind: "CheckAbort" });',
    );
    expect(checkNoDiscardedEffects([bad]).length).toBe(1);
    expect(checkNoDiscardedEffects([good])).toEqual([]);
  });

  it("reports every combinator it matches on when its result is dropped", () => {
    for (const name of ["pure", "perform", "bind", "map", "substFree"]) {
      const code = `${name}(x);`;
      const errors = checkNoDiscardedEffects([parseModule(MODEL, code)]);
      expect(
        errors.some((error) => error.includes(`"${name}()"`)),
        `${code} -> ${errors}`,
      ).toBe(true);
    }
  });

  it("knows the functions that return an effect, through type aliases", () => {
    const types = parseModule(
      "src/features/x/model/types.ts",
      "export type XEffect<A> = Effect<XOp, XOutcomes, A>; export type YEffect<A> = XEffect<A>;",
    );
    const ops = parseModule(
      "src/features/x/model/ops.ts",
      "export function load(): XEffect<number> { return pure(1); } export const save = (): YEffect<void> => pure(undefined); export function plain(): number { return 1; }",
    );
    const errorsOf = (code) => checkNoDiscardedEffects([types, ops, parseModule(MODEL, code)]);
    expect(errorsOf("load();")).toHaveLength(1);
    expect(errorsOf("save();")).toHaveLength(1);
    expect(errorsOf("plain();")).toEqual([]);
    expect(errorsOf("const e = load();")).toEqual([]);
  });
});
