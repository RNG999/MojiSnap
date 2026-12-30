import { describe, expect, it } from "vitest";
import { parseSourceFiles, parseTestFiles } from "./ast.mjs";
import { SRC_DIR, walkFiles } from "./files.mjs";

describe("shared/ast.mjs", () => {
  it("parses the real sources, so that no rule silently runs on nothing", () => {
    const allFiles = walkFiles(SRC_DIR);
    const sources = parseSourceFiles(allFiles).map(({ rel }) => rel);
    const tests = parseTestFiles(allFiles).map(({ rel }) => rel);
    expect(sources).toContain("src/shared/model/effect.ts");
    expect(sources).toContain("src/app/entrypoints/content/index.tsx");
    expect(tests).toContain("src/app/model/content/update.test.ts");
    expect(sources.filter((rel) => tests.includes(rel))).toEqual([]);
  });
});
