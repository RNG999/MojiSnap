import { describe, expect, it } from "vitest";
import { parseModule } from "../shared/ast.mjs";
import { checkNoAliases } from "./alias.mjs";

const check = (code) => checkNoAliases([parseModule("src/features/x/api/a.ts", code)]);

describe("soundness/alias.mjs", () => {
  it("rejects every way of giving a binding a second name across modules", () => {
    for (const [code, expected] of [
      ['import { interpret as go } from "../model";', 'import renames "interpret" to "go"'],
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
      'import { interpret, type Effect } from "../model";',
      'export { a, type B } from "./m"; export * from "./n";',
      "const a = 1; export { a };",
      'import * as styles from "./Panel.css";',
      'import React from "react";',
      'import "./side-effect";',
      "function other() {} const obj = { a: 1 }; const go = other; const { a: b } = obj; go();",
    ]) {
      expect(check(code), code).toEqual([]);
    }
  });

  it("rejects a call under another name for an import, and a name of the module's own for a global", () => {
    for (const [code, expected] of [
      [
        'import { interpret } from "../model"; const run = interpret; run(p);',
        '"run" is another name for the import "interpret"',
      ],
      [
        'import { Effect } from "../model"; const { gen } = Effect; gen(f);',
        '"gen" is another name for the import "Effect"',
      ],
      [
        'import { Effect } from "../model"; function f() { const e = Effect; const g = e.gen; g(f); }',
        '"g" is another name for the import "Effect"',
      ],
      ["const parse = JSON.parse;", 'the global "JSON.parse" another name'],
      ["const { assign } = Object;", 'the global "Object.assign" another name'],
      [
        "let send; send = chrome.runtime.sendMessage;",
        'the global "chrome.runtime.sendMessage" another name',
      ],
      ["const O = Object;", 'the global "Object" another name'],
    ]) {
      const errors = check(code);
      expect(errors, code).toHaveLength(1);
      expect(errors[0], code).toContain(expected);
    }
  });

  it("allows data taken from an import, an import passed on, and a global called or passed on", () => {
    for (const code of [
      'import { SIZES } from "../config"; const { h, w } = SIZES[key]; use(h, w);',
      'import { toMaybe } from "../model"; items.map(toMaybe);',
      'import { interpret } from "../model"; interpret(p);',
      "const text = JSON.stringify(value); const env = { Date, setTimeout };",
      "function f(JSON) { const parse = JSON.parse; return parse; }",
    ]) {
      expect(
        check(code).filter((e) => e.includes("another name")),
        code,
      ).toEqual([]);
    }
  });
});
