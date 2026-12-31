import { describe, expect, it } from "vitest";
import { parseModule } from "../shared/ast.mjs";
import { checkUnusedEffects } from "./unused.mjs";

describe("effect/unused.mjs", () => {
  it("auto-discovers *Op and *Cmd types and catches unemitted kinds", () => {
    const def = parseModule(
      "src/entities/x/model/ops.ts",
      'export type SampleOp = { readonly kind: "Used" } | { readonly kind: "Dead" };',
    );
    const user = parseModule("src/entities/x/model/use.ts", 'const x = { kind: "Used" as const };');

    const errs = checkUnusedEffects([def, user]);
    expect(errs).toHaveLength(1);
    expect(errs[0]).toContain("Dead");
  });

  it("detects unused Msg and Cmd variants across model files", () => {
    const msgDef = parseModule(
      "src/app/model/x/msg.ts",
      'export type SampleMsg = { readonly kind: "Used" } | { readonly kind: "DeadMsg" };',
    );
    const caller = parseModule("src/app/entrypoints/x/index.ts", 'dispatch({ kind: "Used" });');
    const errs = checkUnusedEffects([msgDef, caller]);
    expect(errs).toEqual([
      'src/app/model/x/msg.ts: unused SampleMsg variant "DeadMsg" (nothing builds it)',
    ]);
  });

  it("checks a tagged union whatever it is called, and counts a build in its own file", () => {
    const def = parseModule(
      "src/entities/x/model/step.ts",
      [
        'export type Instruction = { readonly kind: "Go" } | { readonly kind: "Halt" };',
        'export const go = (): Instruction => ({ kind: "Go" });',
      ].join("\n"),
    );
    expect(checkUnusedEffects([def])).toEqual([
      'src/entities/x/model/step.ts: unused Instruction variant "Halt" (nothing builds it)',
    ]);
  });
});
