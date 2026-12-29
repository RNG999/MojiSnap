import { describe, expect, it } from "vitest";
import {
  checkConfigSource,
  checkInlineSuppressionsSource,
  checkRuleScriptSource,
} from "./rules.mjs";

const ALWAYS_EXISTS = () => true;

describe("meta/rules.mjs negative-case fixtures", () => {
  it("config: rejects disallowed [options] or custom sections", () => {
    const toml = `
[options]
storage_wrapper_file = "src/shared/api/chrome/storage.ts"

[exceptions]
paths = []
`;
    const errs = checkConfigSource("scripts/lint/effect/sample.toml", toml, {
      exists: ALWAYS_EXISTS,
    });
    expect(errs).toHaveLength(1);
    expect(errs[0]).toContain("disallowed section [options]");
  });

  it("config: rejects disallowed keys inside [exceptions]", () => {
    const toml = `
[exceptions]
paths = []
reason = "ad-hoc bypass"
`;
    const errs = checkConfigSource("scripts/lint/effect/sample.toml", toml, {
      exists: ALWAYS_EXISTS,
    });
    expect(errs).toHaveLength(1);
    expect(errs[0]).toContain('disallowed key "reason"');
  });

  it("config: rejects non-array paths, duplicates, test files, and dead entries", () => {
    const nonArray = checkConfigSource(
      "scripts/lint/effect/a.toml",
      `[exceptions]\npaths = "src/app/index.ts"\n`,
      { exists: ALWAYS_EXISTS },
    );
    expect(nonArray).toHaveLength(1);
    expect(nonArray[0]).toContain('"paths" must be an array');

    const badEntries = checkConfigSource(
      "scripts/lint/effect/b.toml",
      `[exceptions]
paths = [
  "src/app/a.ts",
  "src/app/a.ts",
  "src/app/a.test.ts",
  "src/app/missing.ts",
]
`,
      { exists: (p) => p !== "src/app/missing.ts" },
    );
    expect(badEntries.some((e) => e.includes('duplicate path "src/app/a.ts"'))).toBe(true);
    expect(badEntries.some((e) => e.includes('test file "src/app/a.test.ts"'))).toBe(true);
    expect(badEntries.some((e) => e.includes('path "src/app/missing.ts" does not exist'))).toBe(
      true,
    );
  });

  it("config: rejects orphan .toml without sibling .mjs and accepts valid [exceptions]", () => {
    const orphan = checkConfigSource(
      "scripts/lint/effect/orphan.toml",
      "[exceptions]\npaths = []",
      {
        hasSiblingScript: false,
      },
    );
    expect(orphan).toHaveLength(1);
    expect(orphan[0]).toContain('missing sibling lint script "orphan.mjs"');

    const valid = checkConfigSource(
      "scripts/lint/effect/valid.toml",
      '[exceptions]\npaths = [\n  "src/app/api/x.ts",\n]\n',
      { exists: ALWAYS_EXISTS },
    );
    expect(valid).toEqual([]);
  });

  it("rule scripts: rejects inline src/ path literals and directory-filter regexes", () => {
    const inlinePath = checkRuleScriptSource(
      "scripts/lint/effect/bad.mjs",
      'const EXEMPT = "src/app/api/x.ts";',
    );
    expect(inlinePath).toHaveLength(1);
    expect(inlinePath[0]).toContain('inline path literal "src/app/api/x.ts"');

    const dirRegex = checkRuleScriptSource(
      "scripts/lint/effect/bad.mjs",
      "const RE = /\\/model\\//u;",
    );
    expect(dirRegex).toHaveLength(1);
    expect(dirRegex[0]).toContain("directory-filter regex");

    const clean = checkRuleScriptSource(
      "scripts/lint/effect/good.mjs",
      'const LABEL = "ok"; const RE = /^foo$/u;',
    );
    expect(clean).toEqual([]);
  });

  it("inline suppressions: rejects oxlint/ts/oxfmt suppression comments and allows normal code", () => {
    const bad = checkInlineSuppressionsSource(
      "src/app/model/x.ts",
      [
        "// normal comment",
        "// @ts-expect-error bypass",
        "// oxlint-disable-next-line no-explicit-any",
        "// oxfmt-ignore",
      ].join("\n"),
    );
    expect(bad).toHaveLength(3);
    expect(bad[0]).toContain(":2:");
    expect(bad[1]).toContain(":3:");
    expect(bad[2]).toContain(":4:");

    const clean = checkInlineSuppressionsSource(
      "src/app/model/x.ts",
      "export const ok = 1; // clean\n",
    );
    expect(clean).toEqual([]);
  });
});
