import { describe, expect, it } from "vitest";
import { parseSource } from "../shared/ast.mjs";
import { checkNoThrow } from "./throw.mjs";

describe("algebra/throw.mjs", () => {
  it("catches a throw statement", () => {
    expect(checkNoThrow([parseSource("src/a.ts", 'throw new Error("x");')]).length).toBe(1);
  });
});
