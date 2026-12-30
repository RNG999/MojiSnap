import { parseSync } from "oxc-parser";
import { describe, expect, it } from "vitest";
import { checkSumStateModeling } from "./sumstate.mjs";

function parse(rel, code) {
  return { rel, program: parseSync(rel, code, { sourceType: "module" }).program };
}

describe("algebra/sumstate.mjs", () => {
  it("catches parallel tag+payload products and multiple is* boolean flags", () => {
    const parallelTag = parse(
      "src/app/model/bad.ts",
      'type Mode = "closed" | "overlay"; interface State { readonly mode: Mode; readonly overlay: { readonly open: boolean }; }',
    );
    const boolExplosion = parse(
      "src/app/model/flags.ts",
      "interface FetchState { readonly isLoading: boolean; readonly isError: boolean; }",
    );
    const sumOk = parse(
      "src/app/model/good.ts",
      'type State = { readonly kind: "closed" } | { readonly kind: "overlay"; readonly open: boolean };',
    );
    expect(checkSumStateModeling([parallelTag]).length).toBe(1);
    expect(checkSumStateModeling([boolExplosion]).length).toBe(1);
    expect(checkSumStateModeling([sumOk])).toEqual([]);
  });
});
