import { describe, expect, it } from "vitest";
import { parseModule } from "../shared/ast.mjs";
import { checkAmbientGlobals } from "./ambient.mjs";

const errorsIn = (code, rel = "src/app/api/x/interpreter.ts") =>
  checkAmbientGlobals([parseModule(rel, code)]);

describe("effect/ambient.mjs", () => {
  it("forbids every global the .toml does not name, in the api layer", () => {
    for (const [code, name] of [
      ["const wide = innerWidth;", "innerWidth"],
      ["navigator.clipboard.writeText('t');", "navigator"],
      ["clearTimeout(1);", "clearTimeout"],
      ["const stored = localStorage.getItem('k');", "localStorage"],
      ["const all = globalThis;", "globalThis"],
      ["window.clearTimeout(1);", "clearTimeout"],
    ]) {
      const errors = errorsIn(code);
      expect(errors, code).toHaveLength(1);
      expect(errors[0], code).toContain(`ambient global "${name}"`);
    }
  });

  it("accepts what the environment supplies and what the .toml names", () => {
    for (const code of [
      "const read = (op, { window }) => window.innerWidth;",
      "const stop = (op, { window }) => window.clearTimeout(op.timer);",
      "const done = Promise.resolve(undefined); const seen = new Map(); Math.max(1, 2);",
      "chrome.runtime.id; fetch('u'); setTimeout(() => 1); document.title; Date.now();",
    ]) {
      expect(errorsIn(code), code).toEqual([]);
    }
  });

  it("leaves the other layers to the other rules", () => {
    expect(errorsIn("navigator.clipboard.writeText('t');", "src/app/model/x/a.ts")).toEqual([]);
    expect(errorsIn("const wide = innerWidth;", "src/app/entrypoints/x/index.ts")).toEqual([]);
    expect(errorsIn("const wide = innerWidth;", "src/app/apis/index.ts")).toEqual([]);
  });
});
