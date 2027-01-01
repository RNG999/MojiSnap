import { describe, expect, it } from "vitest";
import {
  checkConfigSource,
  checkInlineSuppressionsSource,
  checkRuleScriptSource,
  checkTestPlacement,
} from "./rules.mjs";

const ALWAYS_EXISTS = () => true;

function checkBadConfig(toml) {
  return checkConfigSource("scripts/lint/effect/bad.toml", toml, {
    exists: (p) => p !== "src/app/missing.ts",
  });
}

function grant(what, file) {
  return checkConfigSource(
    "scripts/lint/effect/sample.toml",
    `[[exceptions]]\nfiles = ["${file}"]\nwhat = ["${what}"]\nreason = "r"\n`,
    { exists: ALWAYS_EXISTS },
  );
}

describe("meta/rules.mjs negative-case fixtures", () => {
  it("config: throw and async are excepted in a handler layer alone", () => {
    const inPure = "src/shared/model/effect.ts";

    expect(grant("throw", inPure)).toEqual([
      expect.stringContaining(`"throw" cannot be excepted for "${inPure}"`),
    ]);
    expect(grant("async", inPure)).toEqual([
      expect.stringContaining(`"async" cannot be excepted for "${inPure}"`),
    ]);
    expect(grant("throw", "src/shared/api/interpret.ts")).toEqual([]);
    expect(grant("async", "src/app/entrypoints/content/index.tsx")).toEqual([]);
    expect(grant("let", inPure)).toEqual([]);
  });

  it("config: rejects custom sections and the old [exceptions] table", () => {
    const options = { exists: ALWAYS_EXISTS };
    const custom = checkConfigSource(
      "scripts/lint/effect/sample.toml",
      '[options]\nstorage_wrapper_file = "src/shared/api/chrome/storage.ts"\n',
      options,
    );
    expect(custom).toHaveLength(1);
    expect(custom[0]).toContain("disallowed section [options]");

    const table = checkConfigSource(
      "scripts/lint/effect/sample.toml",
      '[exceptions]\npaths = ["src/app/api/x.ts"]\n',
      options,
    );
    expect(table).toHaveLength(1);
    expect(table[0]).toContain("write [[exceptions]] entries");
  });

  it("config: rejects sections their script never reads", () => {
    const toml =
      '[[allow]]\nwhat = ["a"]\nreason = "r"\n[[exceptions]]\nfiles = ["src/app/a.ts"]\nwhat = ["let"]\nreason = "r"\n';
    const check = (scriptCode) =>
      checkConfigSource("scripts/lint/effect/sample.toml", toml, {
        exists: ALWAYS_EXISTS,
        scriptCode,
      });
    expect(check("const allowed = loadAllow(import.meta.url);")).toEqual([
      expect.stringContaining("[[exceptions]] is never read"),
    ]);
    expect(check("const report = createExceptionFilter(import.meta.url);")).toEqual([
      expect.stringContaining("[[allow]] is never read"),
    ]);
    expect(
      check(
        "const a = loadAllow(import.meta.url); const r = createExceptionFilter(import.meta.url);",
      ),
    ).toEqual([]);
  });

  it("config: rejects orphan .toml without sibling .mjs", () => {
    const orphan = checkConfigSource("scripts/lint/effect/orphan.toml", "", {
      hasSiblingScript: false,
    });
    expect(orphan).toHaveLength(1);
    expect(orphan[0]).toContain('missing sibling lint script "orphan.mjs"');
  });

  it("config: accepts [[allow]] and [[exceptions]] entries with a reason", () => {
    const toml = `
[[allow]]
what = ["chrome.storage.local", "chrome.storage.session"]
reason = "local only"

[[exceptions]]
files = ["src/app/api/x.ts"]
what = ["Date.now", "async"]
reason = "browser API"
expiry = "2027-03-31"
`;
    const options = { exists: ALWAYS_EXISTS, today: "2027-03-31" };
    expect(checkConfigSource("scripts/lint/effect/ok.toml", toml, options)).toEqual([]);
    const expired = checkConfigSource("scripts/lint/effect/ok.toml", toml, {
      ...options,
      today: "2027-04-01",
    });
    expect(expired).toHaveLength(1);
    expect(expired[0]).toContain("expired on 2027-03-31");
  });

  it("config: rejects entries without a reason, with unknown keys, or granted twice", () => {
    const cases = [
      ['[[allow]]\nwhat = ["a"]\n', '"reason" is required'],
      ['[[allow]]\nwhat = ["a"]\nreason = "  "\n', '"reason" is required'],
      ['[[allow]]\nwhat = []\nreason = "r"\n', '"what" must be a non-empty array'],
      [
        '[[allow]]\nwhat = ["a"]\nreason = "r"\nfiles = ["src/app/a.ts"]\n',
        'disallowed key "files"',
      ],
      ['[allow]\nwhat = ["a"]\n', "write [[allow]] entries"],
      [
        '[[allow]]\nwhat = ["a"]\nreason = "r"\n[[allow]]\nwhat = ["a"]\nreason = "r2"\n',
        '"a" is granted twice',
      ],
      ['[[exceptions]]\nwhat = ["let"]\nreason = "r"\n', '"files" must be a non-empty array'],
      ['[[allow]]\nwhat = ["b", "a"]\nreason = "r"\n', '"what" must be sorted'],
      [
        '[[allow]]\nwhat = ["b"]\nreason = "r"\n[[allow]]\nwhat = ["a"]\nreason = "r"\n',
        "entries must be sorted",
      ],
      [
        '[[exceptions]]\nfiles = ["src/app/b.ts", "src/app/a.ts"]\nwhat = ["let"]\nreason = "r"\n',
        '"files" must be sorted',
      ],
      [
        '[[exceptions]]\nfiles = ["src/app/missing.ts"]\nwhat = ["let"]\nreason = "r"\n',
        "does not exist",
      ],
      [
        '[[exceptions]]\nfiles = ["src/app/a.test.ts"]\nwhat = ["let"]\nreason = "r"\n',
        "test file",
      ],
      [
        '[[exceptions]]\nfiles = ["src/app/a.ts"]\nwhat = ["let"]\nreason = "r"\nexpiry = "soon"\n',
        '"expiry" must be a date',
      ],
      [
        '[[exceptions]]\nfiles = ["src/app/a.ts"]\nwhat = ["++", "let"]\nreason = "r"\n[[exceptions]]\nfiles = ["src/app/a.ts"]\nwhat = ["let"]\nreason = "r2"\n',
        'let" for "src/app/a.ts" is granted twice',
      ],
    ];
    for (const [toml, expected] of cases) {
      const errs = checkBadConfig(toml);
      expect(errs, toml).toHaveLength(1);
      expect(errs[0]).toContain(expected);
    }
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

describe("checkTestPlacement", () => {
  it("requires a test file beside every rule and a script beside every test file", () => {
    const rule = "scripts/lint/algebra/casts.mjs";
    expect(checkTestPlacement([rule, "scripts/lint/algebra/casts.test.mjs"])).toEqual([]);
    expect(checkTestPlacement([rule])).toEqual([
      `${rule}: rule has no test file (scripts/lint/algebra/casts.test.mjs)`,
    ]);
    const stray = checkTestPlacement([
      rule,
      "scripts/lint/algebra/casts.test.mjs",
      "scripts/lint/rules.test.mjs",
    ]);
    expect(stray).toHaveLength(1);
    expect(stray[0]).toContain("scripts/lint/rules.test.mjs");
  });

  it("does not require tests of shared helpers", () => {
    expect(checkTestPlacement(["scripts/lint/shared/files.mjs", "scripts/lint/index.mjs"])).toEqual(
      [],
    );
  });
});
