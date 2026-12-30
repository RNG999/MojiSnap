import { describe, expect, it } from "vitest";
import { parseModule } from "../shared/ast.mjs";
import { checkTestImports } from "./imports.mjs";

describe("test/imports.mjs", () => {
  it("rejects production code importing .test/.pbt/.fuzz/.e2e modules, allows normal imports", () => {
    const bad = parseModule(
      "src/app/model/a.ts",
      `
        import { x } from "./foo.test";
        import { y } from "./bar.pbt.ts";
        import { z } from "./baz.fuzz";
        import { w } from "../../../e2e/flow.e2e";
      `,
    );
    const good = parseModule("src/app/model/b.ts", 'import { ok } from "./ok";');

    expect(checkTestImports([bad])).toHaveLength(4);
    expect(checkTestImports([good])).toEqual([]);
  });

  it("rejects re-exports, import(), import types, and extension/query variants", () => {
    for (const code of [
      'export { x } from "./foo.fuzz";',
      'export * from "./foo.test";',
      'export * as ns from "./foo.pbt";',
      'void import("./foo.fuzz");',
      'type X = import("./foo.test").X;',
      'import { x } from "./foo.test.js";',
      'import x from "./foo.test.ts?raw";',
    ]) {
      expect(checkTestImports([parseModule("src/app/model/a.ts", code)]), code).toHaveLength(1);
    }
    const good = parseModule("src/app/model/b.ts", 'export * from "./latest"; export const a = 1;');
    expect(checkTestImports([good])).toEqual([]);
  });
});
