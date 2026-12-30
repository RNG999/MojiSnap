import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";
import {
  createExceptionFilter,
  findConfigFiles,
  listAllowances,
  loadAllow,
  withoutAllowance,
} from "./config.mjs";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "lint-config-"));

// Not afterAll: meta/values.mjs replays this file without vitest's hooks.
process.once("exit", () => {
  fs.rmSync(dir, { recursive: true, force: true });
});

/** A rule script's URL whose sibling .toml holds `toml`. */
function ruleWith(name, toml) {
  fs.writeFileSync(path.join(dir, `${name}.toml`), toml);
  return pathToFileURL(path.join(dir, `${name}.mjs`)).href;
}

const EXCEPTIONS = [
  "[[exceptions]]",
  'files = ["src/a.ts", "src/b.ts"]',
  'what = ["let"]',
  'reason = "r"',
  "",
  "[[exceptions]]",
  'files = ["src/a.ts"]',
  'what = ["class"]',
  'reason = "r"',
].join("\n");

function violation(kind) {
  return { kind, message: `uses ${kind}` };
}

function reportFor(moduleUrl, rel, violations) {
  const errors = [];
  createExceptionFilter(moduleUrl)(rel, violations, errors);
  return errors;
}

describe("shared/config.mjs createExceptionFilter", () => {
  const rule = ruleWith("exceptions", EXCEPTIONS);

  it("reports a violation unless its file was granted that kind", () => {
    expect(reportFor(rule, "src/a.ts", [violation("let"), violation("class")])).toEqual([]);
    expect(reportFor(rule, "src/b.ts", [violation("let"), violation("class")])).toEqual([
      "uses class",
    ]);
    expect(reportFor(rule, "src/c.ts", [violation("let")])).toEqual(["uses let"]);
    expect(reportFor(rule, "src/c.ts", [])).toEqual([]);
  });

  it("reports a granted kind that no longer occurs in the file, naming the .toml", () => {
    const stale = reportFor(rule, "src/a.ts", [violation("let")]);
    expect(stale).toHaveLength(1);
    expect(stale[0]).toContain("exceptions.toml");
    expect(stale[0]).toContain('stale exception "class" for "src/a.ts"');
    expect(reportFor(rule, "src/b.ts", [])).toEqual([
      expect.stringContaining('stale exception "let" for "src/b.ts"'),
    ]);
  });

  it("merges the kinds of every entry that names the file", () => {
    expect(reportFor(rule, "src/a.ts", [violation("eval")])).toEqual([
      "uses eval",
      expect.stringContaining('stale exception "let"'),
      expect.stringContaining('stale exception "class"'),
    ]);
  });

  it("grants nothing when the .toml has no [[exceptions]]", () => {
    const empty = ruleWith("no-exceptions", '[[allow]]\nwhat = ["x"]\nreason = "r"\n');
    expect(reportFor(empty, "src/a.ts", [violation("let")])).toEqual(["uses let"]);
  });
});

describe("shared/config.mjs allowances", () => {
  const toml = [
    "[[allow]]",
    'what = ["alpha", "beta"]',
    'reason = "r"',
    "",
    "[[allow]]",
    'what = ["gamma"]',
    'reason = "r"',
  ].join("\n");
  const rule = ruleWith("allow", toml);
  const configPath = path.join(dir, "allow.toml");

  it("loadAllow answers for every value of every [[allow]] entry", () => {
    const allowed = loadAllow(rule);
    expect(["alpha", "beta", "gamma"].map((value) => allowed.has(value))).toEqual([
      true,
      true,
      true,
    ]);
    expect(allowed.has("delta")).toBe(false);
    expect(allowed.some((value) => value.startsWith("ga"))).toBe(true);
    expect(allowed.some((value) => value.startsWith("de"))).toBe(false);
  });

  it("loadAllow allows nothing when the .toml has no [[allow]]", () => {
    const allowed = loadAllow(ruleWith("no-allow", EXCEPTIONS));
    expect(allowed.has("let")).toBe(false);
    expect(allowed.some(() => true)).toBe(false);
  });

  it("listAllowances lists each value with the file it comes from", () => {
    expect(listAllowances(configPath)).toEqual([
      { configPath, value: "alpha" },
      { configPath, value: "beta" },
      { configPath, value: "gamma" },
    ]);
    expect(listAllowances(path.join(dir, "no-allow.toml"))).toEqual([]);
  });

  it("withoutAllowance hides exactly one value of one file while fn runs, and restores it", () => {
    const allowed = loadAllow(rule);
    const other = loadAllow(ruleWith("other", '[[allow]]\nwhat = ["beta"]\nreason = "r"\n'));
    const during = withoutAllowance({ configPath, value: "beta" }, () => ({
      beta: allowed.has("beta"),
      alpha: allowed.has("alpha"),
      someBeta: allowed.some((value) => value === "beta"),
      otherBeta: other.has("beta"),
    }));
    expect(during).toEqual({ beta: false, alpha: true, someBeta: false, otherBeta: true });
    expect(allowed.has("beta")).toBe(true);

    expect(() =>
      withoutAllowance({ configPath, value: "alpha" }, () => {
        throw new Error("boom");
      }),
    ).toThrow("boom");
    expect(allowed.has("alpha")).toBe(true);
  });
});

describe("shared/config.mjs findConfigFiles", () => {
  it("finds every .toml under a directory, at any depth, and nothing else", () => {
    const root = fs.mkdtempSync(path.join(dir, "tree-"));
    fs.mkdirSync(path.join(root, "a", "b"), { recursive: true });
    for (const rel of ["top.toml", "a/mid.toml", "a/b/deep.toml", "a/rule.mjs", "a/b/toml"]) {
      fs.writeFileSync(path.join(root, rel), "");
    }
    expect(
      findConfigFiles(root)
        .map((full) => path.relative(root, full))
        .toSorted(),
    ).toEqual(["a/b/deep.toml", "a/mid.toml", "top.toml"]);
  });
});
