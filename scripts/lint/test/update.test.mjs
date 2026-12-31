import { describe, expect, it } from "vitest";
import { parseModule } from "../shared/ast.mjs";
import { checkUpdateTestObligation } from "./update.mjs";

const source = (code) => parseModule("src/app/model/foo/update.ts", code);
const pbt = (code) => parseModule("src/app/model/foo/update.pbt.ts", code);

const UPDATE = "export function updateFoo(m: S, msg: M): Transition<S, C> { return [m, []]; }";
const ARROW = "export const updateFoo = (m: S, msg: M): Transition<S, C> => [m, []];";
const REAL_PBT =
  'import * as fc from "fast-check"; import { updateFoo } from "./update"; fc.assert(fc.property(arb, (m) => updateFoo(m)));';

const ENTRY = "src/app/entrypoints/x/index.ts";
const STEP = "src/app/model/foo/step.ts";
const stepModule = parseModule(STEP, "export function stepFoo(m, msg) { return [m, []]; }");
const entry = (code) => parseModule(ENTRY, code);
const START = "startProgram({ init, update: stepFoo, run });";

describe("the update a program is started with", () => {
  it("needs property tests whatever it is named", () => {
    const started = entry(`import { stepFoo } from "../../model/foo/step"; ${START}`);
    const errors = checkUpdateTestObligation([started, stepModule], []);
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain(STEP);

    const stepPbt = parseModule(
      "src/app/model/foo/step.pbt.ts",
      'import * as fc from "fast-check"; import { stepFoo } from "./step"; fc.assert(fc.property(arb, (m) => stepFoo(m)));',
    );
    expect(checkUpdateTestObligation([started, stepModule], [stepPbt])).toEqual([]);
    expect(checkUpdateTestObligation([stepModule], [])).toEqual([]);
  });

  it("is followed through a re-export to the module that defines it", () => {
    const barrel = parseModule(
      "src/app/model/foo/index.ts",
      'export { stepFoo as stepBar } from "./step";',
    );
    const started = entry(
      'import { stepBar } from "../../model/foo"; startProgram({ init, update: stepBar, run });',
    );
    const errors = checkUpdateTestObligation([started, barrel, stepModule], []);
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain(STEP);
  });

  it("is an error when it is written in place or cannot be followed", () => {
    for (const code of [
      "startProgram({ init, update: (m) => [m, []], run });",
      `const stepFoo = (m) => [m, []]; ${START}`,
      `import { stepFoo } from "some-package"; ${START}`,
      "startProgram({ init, run });",
      "startProgram(options);",
    ]) {
      const errors = checkUpdateTestObligation([entry(code), stepModule], []);
      expect(errors, code).toHaveLength(1);
      expect(errors[0]).toContain("imported from src");
    }
  });
});

describe("test/update.mjs", () => {
  it("requires co-located .pbt.ts for modules defining update transitions", () => {
    const untested = parseModule(
      "src/app/model/untested/update.ts",
      "export function updateFoo(m: S, msg: M): Transition<S, C> { return [m, []]; }",
    );
    expect(checkUpdateTestObligation([untested], []).length).toBe(1);
  });

  it("sees an update whatever its return type is written as", () => {
    for (const code of [
      "type Step = Transition<S, C>; export function updateFoo(m: S, msg: M): Step { return [m, []]; }",
      "export function updateFoo(m: S, msg: M) { return [m, []]; }",
    ]) {
      expect(checkUpdateTestObligation([source(code)], []), code).toHaveLength(1);
    }
  });

  it("sees updates written as arrow functions", () => {
    expect(checkUpdateTestObligation([source(ARROW)], [])).toHaveLength(1);
    expect(checkUpdateTestObligation([source(ARROW)], [pbt(REAL_PBT)])).toEqual([]);
  });

  it("knows fast-check's assert under whatever name the test imported it", () => {
    for (const code of [
      'import { assert, property } from "fast-check"; import { updateFoo } from "./update"; assert(property(arb, (m) => updateFoo(m)));',
      'import * as check from "fast-check"; import { updateFoo } from "./update"; check.assert(check.property(arb, (m) => updateFoo(m)));',
    ]) {
      expect(checkUpdateTestObligation([source(UPDATE)], [pbt(code)]), code).toEqual([]);
    }
  });

  it("a file that does not test the module does not count", () => {
    for (const code of [
      "",
      'import { updateFoo } from "./update";',
      'import * as fc from "fast-check"; fc.assert(fc.property(arb, () => true));',
      'import { updateFoo } from "./update"; fc.assert(fc.property(arb, (m) => updateFoo(m)));',
      'import * as fc from "fast-check"; import type { updateFoo } from "./update"; fc.assert(fc.property(arb, () => true));',
      'import * as fc from "fast-check"; import { other } from "./other"; fc.assert(fc.property(arb, () => true));',
    ]) {
      expect(checkUpdateTestObligation([source(UPDATE)], [pbt(code)]), code).toHaveLength(1);
    }
    const elsewhere = parseModule("src/app/model/bar/update.pbt.ts", REAL_PBT);
    expect(checkUpdateTestObligation([source(UPDATE)], [elsewhere])).toHaveLength(1);
  });
});
