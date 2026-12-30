import { describe, expect, it } from "vitest";
import { parseSource } from "../shared/ast.mjs";
import { checkSumStateModeling } from "./sumstate.mjs";

describe("algebra/sumstate.mjs", () => {
  it("catches parallel tag+payload products and multiple is* boolean flags", () => {
    const parallelTag = parseSource(
      "src/app/model/bad.ts",
      'type Mode = "closed" | "overlay"; interface State { readonly mode: Mode; readonly overlay: { readonly open: boolean }; }',
    );
    const boolExplosion = parseSource(
      "src/app/model/flags.ts",
      "interface FetchState { readonly isLoading: boolean; readonly isError: boolean; }",
    );
    const sumOk = parseSource(
      "src/app/model/good.ts",
      'type State = { readonly kind: "closed" } | { readonly kind: "overlay"; readonly open: boolean };',
    );
    expect(checkSumStateModeling([parallelTag]).length).toBe(1);
    expect(checkSumStateModeling([boolExplosion]).length).toBe(1);
    expect(checkSumStateModeling([sumOk])).toEqual([]);
  });
});
