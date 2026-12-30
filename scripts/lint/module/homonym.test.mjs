import { describe, expect, it } from "vitest";
import { parseModule } from "../shared/ast.mjs";
import { checkNoHomonymTypes } from "./homonym.mjs";

describe("module/homonym.mjs", () => {
  it("catches exported types sharing the same name across modules", () => {
    const f1 = parseModule("src/a.ts", "export interface Item { readonly id: string }");
    const f2 = parseModule("src/b.ts", "export type Item = { readonly name: string };");
    expect(checkNoHomonymTypes([f1, f2]).length).toBe(1);
  });
});
