import path from "node:path";
import { parseSync } from "oxc-parser";
import { describe, expect, it } from "vitest";
import { ROOT_DIR } from "../shared/files.mjs";
import { checkImportContainment } from "./containment.mjs";
import { checkSourceFileTypes } from "./filetype.mjs";
import { checkNaming } from "./naming.mjs";
import { checkAppSegmentEntries } from "./segments.mjs";

const entry = (name, dir) => ({ name, isDirectory: () => dir });

describe("fsd/naming.mjs & fsd/segments.mjs", () => {
  it("naming: rejects underscores and vague names (helper/util/common), allows clear names", () => {
    const errs = checkNaming([
      path.join(ROOT_DIR, "src/shared/lib/bad_name.ts"),
      path.join(ROOT_DIR, "src/shared/lib/string-utils.ts"),
      path.join(ROOT_DIR, "src/shared/lib/common/foo.ts"),
      path.join(ROOT_DIR, "src/shared/lib/ocr-helper.ts"),
      path.join(ROOT_DIR, "src/shared/lib/math/median.ts"),
    ]);
    expect(errs).toHaveLength(4);
    expect(errs[0]).toContain("underscores '_' are forbidden");
    expect(errs[1]).toContain("vague name");
    expect(errs[2]).toContain("vague name");
    expect(errs[3]).toContain("vague name");
  });

  it("segments: rejects top-level files and non-standard segments under src/app/", () => {
    const errs = checkAppSegmentEntries([
      entry("api", true),
      entry("entrypoints", true),
      entry("model", true),
      entry("index.ts", false),
      entry("misc", true),
    ]);
    expect(errs).toHaveLength(2);
    expect(errs[0]).toContain("files cannot be placed directly under src/app/");
    expect(errs[1]).toContain("non-standard FSD segment");
  });
});

const check = (code, rel = "src/shared/lib/a.ts") =>
  checkImportContainment([
    { rel, program: parseSync(rel, code, { sourceType: "module" }).program },
  ]);

const at = (name) => path.join(ROOT_DIR, "src/shared/lib", name);

describe("fsd/filetype.mjs & fsd/containment.mjs", () => {
  it("filetype: rejects every file the other rules would not parse", () => {
    const bad = ["a.mts", "a.cts", "a.js", "a.mjs", "a.jsx", "a.json", "linked-dir"];
    expect(checkSourceFileTypes(bad.map(at))).toHaveLength(bad.length);
    expect(checkSourceFileTypes(["a.ts", "a.tsx", "a.css.ts", "a.test.ts"].map(at))).toEqual([]);
  });

  it("containment: rejects every import form that leaves src/", () => {
    for (const code of [
      'import { x } from "../../../ext/evil";',
      'import type { X } from "../../../ext/evil";',
      'import "../../../ext/evil";',
      'export { x } from "../../../ext/evil";',
      'export * from "../../../ext/evil";',
      'void import("../../../ext/evil");',
      "void import(`../../../ext/evil`);",
      'type X = import("../../../ext/evil").X;',
      'import { x } from "../../../src-evil/a";',
      'import { x } from "/ext/evil";',
      'import { x } from "file:///ext/evil.ts";',
    ]) {
      expect(check(code), code).toHaveLength(1);
    }
  });

  it("containment: rejects targets that cannot be decided statically", () => {
    expect(check("void import(target);")[0]).toContain("must be a static string");
    expect(check("void import(`../${name}`);")[0]).toContain("must be a static string");
    expect(check('import.meta.glob("../../../ext/*.ts");')[0]).toContain("must be a static string");
  });

  it("containment: allows packages, imports within src/, and local exports", () => {
    expect(
      check(`
        import React from "react";
        import { a } from "../../features/ocr";
        import { b } from "./b";
        import { c } from ".";
        export { a, b, c };
        export const d = 1;
      `),
    ).toEqual([]);
  });
});
