import { parseSync } from "oxc-parser";
import { describe, expect, it } from "vitest";
import { checkEffectPurity } from "./purity.mjs";

function parse(rel, code) {
  return { rel, program: parseSync(rel, code, { sourceType: "module" }).program };
}

const MODEL = "src/entities/x/model/a.ts";

/** [code, text the reported error must contain] */
const FORBIDDEN = [
  ["const d = new Date();", "new Date()"],
  ["const p = new Promise(run);", "new Promise()"],
  ...["requestAnimationFrame", "setInterval", "setTimeout"].map((name) => [
    `${name}(run);`,
    `"${name}()"`,
  ]),
  ["const t = document.title;", '"document.*"'],
];

describe("effect/purity.mjs", () => {
  it("catches async, timers, Date.now, Math.random, and DOM globals in pure layers", () => {
    const badAsync = parse("src/entities/x/model/a.ts", "async function f() { return 1; }");
    const badClock = parse("src/entities/x/model/b.ts", "const t = Date.now();");
    const badRand = parse("src/entities/x/model/c.ts", "const r = Math.random();");
    const badDom = parse("src/entities/x/model/d.ts", "const h = window.innerHeight;");
    const good = parse(
      "src/entities/x/model/e.ts",
      "export const add = (a: number, b: number) => a + b;",
    );

    expect(checkEffectPurity([badAsync]).length).toBeGreaterThan(0);
    expect(checkEffectPurity([badClock]).length).toBeGreaterThan(0);
    expect(checkEffectPurity([badRand]).length).toBeGreaterThan(0);
    expect(checkEffectPurity([badDom]).length).toBeGreaterThan(0);
    expect(checkEffectPurity([good])).toEqual([]);
  });

  it("reports every value it matches on when the code uses it", () => {
    for (const [code, expected] of FORBIDDEN) {
      const errors = checkEffectPurity([parse(MODEL, code)]);
      expect(
        errors.some((error) => error.includes(expected)),
        `${code} -> ${errors}`,
      ).toBe(true);
    }
  });
});
