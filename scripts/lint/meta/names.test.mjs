import { describe, expect, it } from "vitest";
import { findMissingPaths, findUnknownNames } from "./names.mjs";

const KNOWN = new Set(["interpretAsync", "innerHTML"]);
const isKnown = (name) => KNOWN.has(name);
const REL = "scripts/lint/effect/sample.mjs";
const exists = (target) => target === "src/app/entrypoints/";

describe("meta/names.mjs", () => {
  it("reports names that nothing defines, wherever the rule writes them", () => {
    const code = `
import { walkAst } from "../shared/ast.mjs";
const BANNED = new Set(["interpretAsync", "interpretSynk"]);
const isBad = (name) => name === "startProgramme" || name === "innerHTML";
`;
    expect(findUnknownNames(REL, code, isKnown)).toEqual([
      { value: "interpretSynk", line: 3 },
      { value: "startProgramme", line: 4 },
    ]);
  });

  it("ignores text that is not a name, and the kind a rule gives its violations", () => {
    const code = `
errors.push({ kind: "mutableThing", message: \`\${rel}: is forbidden\` });
const HINT = "is forbidden (route through Effect)";
const EXT = ".css.ts";
`;
    expect(findUnknownNames(REL, code, isKnown)).toEqual([]);
  });

  it("reports src/ paths that do not exist", () => {
    const code = 'export const A = "src/app/entrypoints/";\nexport const B = "src/app/gone/";\n';
    expect(findMissingPaths("scripts/lint/shared/files.mjs", code, exists)).toEqual([
      { value: "src/app/gone/", line: 2 },
    ]);
  });
});
