import { parseSync } from "oxc-parser";
import { describe, expect, it } from "vitest";
import { checkNoHomonymTypes } from "./homonym.mjs";

function parse(rel, code) {
  return { rel, program: parseSync(rel, code, { sourceType: "module" }).program };
}

describe("fsd/homonym.mjs", () => {
  it("catches exported types sharing the same name across modules", () => {
    const f1 = parse("src/a.ts", "export interface Item { readonly id: string }");
    const f2 = parse("src/b.ts", "export type Item = { readonly name: string };");
    expect(checkNoHomonymTypes([f1, f2]).length).toBe(1);
  });
});
