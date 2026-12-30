import { describe, expect, it } from "vitest";
import { parseSource } from "../shared/ast.mjs";
import { checkUnusedEffects } from "./unused.mjs";

describe("effect/unused.mjs", () => {
  it("auto-discovers *Op and *Cmd types and catches unemitted kinds", () => {
    const def = parseSource(
      "src/entities/x/model/ops.ts",
      'export type SampleOp = { readonly kind: "Used" } | { readonly kind: "Dead" };',
    );
    const user = parseSource("src/entities/x/model/use.ts", 'const x = { kind: "Used" as const };');

    const errs = checkUnusedEffects([def, user]);
    expect(errs).toHaveLength(1);
    expect(errs[0]).toContain("Dead");
  });

  it("detects unused Msg and Cmd variants across model files", () => {
    const msgDef = parseSource(
      "src/app/model/x/msg.ts",
      'export type SampleMsg = { readonly kind: "Used" } | { readonly kind: "DeadMsg" };',
    );
    const caller = parseSource("src/app/entrypoints/x/index.ts", 'dispatch({ kind: "Used" });');
    const errs = checkUnusedEffects([msgDef, caller]);
    expect(errs).toEqual(['src/app/model/x/msg.ts: unused SampleMsg effect "DeadMsg"']);
  });
});
