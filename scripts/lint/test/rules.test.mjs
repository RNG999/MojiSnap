import path from "node:path";
import { parseSync } from "oxc-parser";
import { describe, expect, it } from "vitest";
import { ROOT_DIR } from "../shared/files.mjs";
import { checkTestColocation } from "./colocation.mjs";
import { checkTestImports } from "./imports.mjs";
import { checkAwaitedProperties } from "./unawaited.mjs";

function parseFixture(rel, code) {
  const { program } = parseSync(rel, code, { sourceType: "module" });
  return { rel, program };
}

const checkAwaited = (code) =>
  checkAwaitedProperties([parseFixture("src/shared/lib/a.pbt.ts", code)]);

describe("test/colocation.mjs & test/imports.mjs", () => {
  it("colocation: rejects top-level tests/, .e2e.ts in src/, and orphan tests; allows colocated pairs", () => {
    const testsDir = path.join(ROOT_DIR, "tests");
    const e2eInSrc = path.join(ROOT_DIR, "src/app/flow.e2e.ts");
    const orphanTest = path.join(ROOT_DIR, "src/shared/lib/orphan.test.ts");
    const goodTest = path.join(ROOT_DIR, "src/shared/lib/ok.pbt.ts");
    const goodImpl = path.join(ROOT_DIR, "src/shared/lib/ok.ts");

    const errs = checkTestColocation([e2eInSrc, orphanTest, goodTest, goodImpl], {
      exists: (p) => p === testsDir || p === goodImpl,
    });
    expect(errs).toHaveLength(3);
    expect(errs[0]).toContain("top-level tests/ directory is forbidden");
    expect(errs[1]).toContain("E2E tests must live under top-level e2e/");
    expect(errs[2]).toContain("missing co-located implementation file");
  });

  it("imports: rejects production code importing .test/.pbt/.fuzz/.e2e modules, allows normal imports", () => {
    const bad = parseFixture(
      "src/app/model/a.ts",
      `
        import { x } from "./foo.test";
        import { y } from "./bar.pbt.ts";
        import { z } from "./baz.fuzz";
        import { w } from "../../../e2e/flow.e2e";
      `,
    );
    const good = parseFixture("src/app/model/b.ts", 'import { ok } from "./ok";');

    expect(checkTestImports([bad])).toHaveLength(4);
    expect(checkTestImports([good])).toEqual([]);
  });

  it("imports: rejects re-exports, import(), import types, and extension/query variants", () => {
    for (const code of [
      'export { x } from "./foo.fuzz";',
      'export * from "./foo.test";',
      'export * as ns from "./foo.pbt";',
      'void import("./foo.fuzz");',
      'type X = import("./foo.test").X;',
      'import { x } from "./foo.test.js";',
      'import x from "./foo.test.ts?raw";',
    ]) {
      expect(checkTestImports([parseFixture("src/app/model/a.ts", code)]), code).toHaveLength(1);
    }
    const good = parseFixture(
      "src/app/model/b.ts",
      'export * from "./latest"; export const a = 1;',
    );
    expect(checkTestImports([good])).toEqual([]);
  });

  it("unawaited: rejects fast-check assertions whose promise is dropped, allows awaited ones", () => {
    for (const code of [
      'import * as fc from "fast-check"; it("x", () => { fc.assert(p); });',
      'import fc from "fast-check"; it("x", async () => { void fc.assert(p); });',
      'import { assert } from "fast-check"; it("x", () => { assert(p); });',
      'import { assert as holds } from "fast-check"; it("x", () => { holds(p); });',
      'import * as fc from "fast-check"; it("x", () => { fc["assert"](p); });',
    ]) {
      expect(checkAwaited(code), code).toHaveLength(1);
    }
    expect(
      checkAwaited(
        'import * as fc from "fast-check"; it("x", async () => { await fc.assert(p); });',
      ),
    ).toEqual([]);
    expect(checkAwaited('import { assert } from "./own"; assert(p);')).toEqual([]);
  });
});
