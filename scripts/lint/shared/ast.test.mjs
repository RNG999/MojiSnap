import { describe, expect, it } from "vitest";
import { parseE2eFiles, parseFiles, parseTestFiles } from "./ast.mjs";
import { SRC_DIR, walkFiles } from "./files.mjs";

describe("shared/ast.mjs", () => {
  it("parses the real sources, so that no rule silently runs on nothing", () => {
    const allFiles = walkFiles(SRC_DIR);
    const sources = parseFiles(allFiles).map(({ rel }) => rel);
    const tests = parseTestFiles(allFiles).map(({ rel }) => rel);
    expect(sources).toContain("src/shared/model/effect.ts");
    expect(sources).toContain("src/app/entrypoints/content/index.tsx");
    expect(tests).toContain("src/pages/content/model/update.test.ts");
    const e2e = parseE2eFiles().map(({ rel }) => rel);
    expect(e2e).toContain("e2e/harness.ts");
    expect(e2e).toContain("e2e/extension.e2e.ts");
    expect(sources.filter((rel) => tests.includes(rel))).toEqual([]);
  });
});
