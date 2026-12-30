import { describe, expect, it } from "vitest";
import { findHiddenAllowances, listMutants } from "./mutants.mjs";

/** Rules under test see plain names instead of parsed files. */
const NAMES = ["CardProps", "clip", "eval", "z5"];

async function load(source) {
  const url = `data:text/javascript,${encodeURIComponent(`${source}; export { check };`)}`;
  const { check } = await import(/* @vite-ignore */ url);
  return () => check(NAMES);
}

async function hiddenIn(body) {
  const code = `const check = (names) => names.flatMap((name) => { ${body} });`;
  const { hidden } = await findHiddenAllowances(
    listMutants("scripts/lint/x/rule.mjs", code),
    await load(code),
    (mutant) => load(mutant.code),
  );
  return hidden.map((m) => m.source);
}

describe("shared/mutants.mjs", () => {
  it("finds allowances however they are written", async () => {
    const cases = [
      ['return name.endsWith("Props") ? [] : [name];', '"Props"'],
      ['if (name === "clip") { return []; } return [name];', '"clip"'],
      ['if (name !== "clip") { return [name]; } return [];', '"clip"'],
      ['return new Set(["clip"]).has(name) ? [] : [name];', '"clip"'],
      ["return /^clip$/u.test(name) ? [] : [name];", "/^clip$/u"],
      ["return name === `clip` ? [] : [name];", "`clip`"],
      ["return { clip: true }[name] ? [] : [name];", "clip"],
      ["return Number(name.slice(1)) <= 10 ? [] : [name];", "10"],
    ];
    for (const [body, expected] of cases) {
      expect(await hiddenIn(body), body).toContain(expected);
    }
  });

  it("does not report records, loops, or length checks", async () => {
    expect(
      await hiddenIn(
        "const r = { label: name.trim() }; for (let i = 0; i < 1; i += 1) { if (r.label.length === 0) { return []; } } return [name];",
      ),
    ).toEqual([]);
  });

  it("does not report the kind a rule gives its violations", async () => {
    expect(
      await hiddenIn(
        'const v = { kind: "name", message: name }; return v.kind === "name" ? [v.message] : [];',
      ),
    ).toEqual([]);
  });

  it("does not report bans, even when nothing matches them", async () => {
    expect(await hiddenIn('return name === "eval" ? [name] : [];')).toEqual([]);
    expect(await hiddenIn('return new Set(["eval", "with"]).has(name) ? [name] : [];')).toEqual([]);
  });
});
