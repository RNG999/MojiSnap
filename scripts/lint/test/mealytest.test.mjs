import { parseSync } from "oxc-parser";
import { describe, expect, it } from "vitest";
import { checkMealyTestObligation } from "./mealytest.mjs";

function parse(rel, code) {
  return { rel, program: parseSync(rel, code, { sourceType: "module" }).program };
}

const source = (code) => parse("src/app/model/foo/update.ts", code);
const pbt = (code) => parse("src/app/model/foo/update.pbt.ts", code);

const UPDATE = "export function updateFoo(m: S, msg: M): Transition<S, C> { return [m, []]; }";
const ARROW = "export const updateFoo = (m: S, msg: M): Transition<S, C> => [m, []];";
const REAL_PBT =
  'import { updateFoo } from "./update"; fc.assert(fc.property(arb, (m) => updateFoo(m)));';

describe("test/mealytest.mjs", () => {
  it("requires co-located .pbt.ts for modules defining Mealy update transitions", () => {
    const untestedMealy = parse(
      "src/app/model/untested/update.ts",
      "export function updateFoo(m: S, msg: M): Transition<S, C> { return [m, []]; }",
    );
    expect(checkMealyTestObligation([untestedMealy], []).length).toBe(1);
  });

  it("sees updates written as arrow functions", () => {
    expect(checkMealyTestObligation([source(ARROW)], [])).toHaveLength(1);
    expect(checkMealyTestObligation([source(ARROW)], [pbt(REAL_PBT)])).toEqual([]);
  });

  it("a file that does not test the module does not count", () => {
    for (const code of [
      "",
      'import { updateFoo } from "./update";',
      "fc.assert(fc.property(arb, () => true));",
      'import type { updateFoo } from "./update"; fc.assert(fc.property(arb, () => true));',
      'import { other } from "./other"; fc.assert(fc.property(arb, () => true));',
    ]) {
      expect(checkMealyTestObligation([source(UPDATE)], [pbt(code)]), code).toHaveLength(1);
    }
    const elsewhere = parse("src/app/model/bar/update.pbt.ts", REAL_PBT);
    expect(checkMealyTestObligation([source(UPDATE)], [elsewhere])).toHaveLength(1);
  });
});
