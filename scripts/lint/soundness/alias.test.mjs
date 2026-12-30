import { describe, expect, it } from "vitest";
import { parseModule } from "../shared/ast.mjs";
import { checkNoAliases } from "./alias.mjs";

const check = (code) => checkNoAliases([parseModule("src/features/x/api/a.ts", code)]);

describe("soundness/alias.mjs", () => {
  it("rejects every way of giving a binding a second name across modules", () => {
    for (const [code, expected] of [
      [
        'import { interpretAsync as go } from "../model";',
        'import renames "interpretAsync" to "go"',
      ],
      ['import { "a-b" as ab } from "../model";', 'import renames "a-b" to "ab"'],
      ['import { useState as s } from "react";', 'import renames "useState" to "s"'],
      ['import { type A as B } from "../model";', 'import renames "A" to "B"'],
      ['export { palette as vars } from "./palette";', 'export renames "palette" to "vars"'],
      ["const a = 1; export { a as b };", 'export renames "a" to "b"'],
      ['export { a as "x-y" } from "./m";', 'export renames "a" to "x-y"'],
      ['export * as model from "../model";', "export * as model hides"],
      ['import * as M from "../model";', "import * as M hides"],
      ['import * as React from "react";', "import * as React hides"],
      ['import * as styles from "./a.css.ts";', "import * as styles hides"],
      ['import run from "./runner";', 'default import "run" names'],
      ['import run, { other } from "../runner";', 'default import "run" names'],
    ]) {
      const errors = check(code);
      expect(errors, code).toHaveLength(1);
      expect(errors[0], code).toContain(expected);
    }
  });

  it("allows same-name imports and exports, style namespaces and package defaults", () => {
    for (const code of [
      'import { interpretAsync, type Effect } from "../model";',
      'export { a, type B } from "./m"; export * from "./n";',
      "const a = 1; export { a };",
      'import * as styles from "./Panel.css";',
      'import React from "react";',
      'import "./side-effect";',
      "const go = other; const { a: b } = obj;",
    ]) {
      expect(check(code), code).toEqual([]);
    }
  });
});
