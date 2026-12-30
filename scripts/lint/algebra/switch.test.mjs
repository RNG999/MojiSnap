import { parseSync } from "oxc-parser";
import { describe, expect, it } from "vitest";
import { checkNoSwitch } from "./switch.mjs";

function parse(rel, code) {
  return { rel, program: parseSync(rel, code, { sourceType: "module" }).program };
}

const MODEL = "src/entities/x/model/a.ts";
const switchErrors = (code) => checkNoSwitch([parse(MODEL, code)]);

describe("algebra/switch.mjs", () => {
  it("catches a switch statement", () => {
    expect(checkNoSwitch([parse("src/a.ts", "switch (x) { default: break; }")]).length).toBe(1);
  });

  it("rejects comparing one tag with two or more variants in a function", () => {
    for (const code of [
      'function f(msg) { if (msg.type === "a") { return 1; } if (msg.type === "b") { return 2; } return 0; }',
      'const f = (s) => (s.kind === "open" ? 1 : s.kind !== "closed" ? 2 : 3);',
      'function f(e) { return "impure" === e.tag || e.tag === "pure"; }',
      'if (state.panel.kind === "overlay" && state.panel.kind !== "clipboard") { run(); }',
    ]) {
      expect(switchErrors(code), code).toHaveLength(1);
    }
  });

  it("accepts a test for one variant, and tests in separate functions", () => {
    for (const code of [
      'function f(m) { return m.kind === "just" ? m.value : 0; }',
      'function f(m) { if (m.kind === "just") { use(m); } return m.kind === "just"; }',
      'const a = (m) => m.kind === "just"; const b = (m) => m.kind === "nothing";',
      'function f(a, b) { return a.kind === "just" && b.kind === "nothing"; }',
      'function f(m) { return m.kind === other.kind || m[key] === "a" || m.name === "a" || m.name === "b"; }',
      'function f(get) { return get().kind === "a" || get().kind === "b"; }',
    ]) {
      expect(switchErrors(code), code).toEqual([]);
    }
  });

  it("still rejects switch", () => {
    expect(switchErrors("switch (x) { default: }")).toHaveLength(1);
  });
});
