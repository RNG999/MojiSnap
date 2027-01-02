import path from "node:path";
import { describe, expect, it } from "vitest";
import { ROOT_DIR } from "../shared/files.mjs";
import { parseModule } from "../shared/ast.mjs";
import { checkTestColocation, checkTestReachesSource } from "./colocation.mjs";

const sources = (files) => Object.entries(files).map(([rel, code]) => parseModule(rel, code));

const run = (test, production) =>
  checkTestReachesSource(
    sources({ "src/a/sum.ts": "export const sum = 1;", ...production }),
    sources({ "src/a/sum.test.ts": test }),
  );

const loads = (test) =>
  checkTestReachesSource(
    sources({ "src/a/sum.ts": "export const sum = 1;" }),
    sources({ "src/a/sum.carry.pbt.ts": test }),
  );

describe("test/colocation.mjs", () => {
  it("rejects top-level tests/, .e2e.ts in src/, and orphan tests; allows colocated pairs", () => {
    const testsDir = path.join(ROOT_DIR, "tests");
    const e2eInSrc = path.join(ROOT_DIR, "src/app/flow.e2e.ts");
    const orphanTest = path.join(ROOT_DIR, "src/shared/lib/orphan.test.ts");
    const goodTest = path.join(ROOT_DIR, "src/shared/lib/ok.pbt.ts");
    const goodImpl = path.join(ROOT_DIR, "src/shared/lib/ok.ts");

    const errs = checkTestColocation([e2eInSrc, orphanTest, goodTest, goodImpl], {
      exists: (p) => p === testsDir || p === goodImpl,
    });
    expect(errs).toHaveLength(3);
    expect(errs[0]).toContain("top-level tests/ directory is forbidden");
    expect(errs[1]).toContain("E2E tests must live under top-level e2e/");
    expect(errs[2]).toContain("missing co-located implementation file");
  });

  it("lets the laws of one subject of a module sit beside it under the subject's name", () => {
    const impl = path.join(ROOT_DIR, "src/shared/lib/sum.ts");
    const ofSubject = path.join(ROOT_DIR, "src/shared/lib/sum.carry.pbt.ts");
    const ofNothing = path.join(ROOT_DIR, "src/shared/lib/other.carry.pbt.ts");
    const tooDeep = path.join(ROOT_DIR, "src/shared/lib/sum.carry.twice.pbt.ts");
    const errs = checkTestColocation([impl, ofSubject, ofNothing, tooDeep], {
      exists: (p) => p === impl,
    });
    expect(errs).toEqual([
      expect.stringContaining("src/shared/lib/other.carry.pbt.ts: missing co-located"),
      expect.stringContaining("src/shared/lib/sum.carry.twice.pbt.ts: missing co-located"),
    ]);
    expect(loads('import { sum } from "./sum"; sum;')).toEqual([]);
    expect(loads("export const nothing = 1;")).toEqual([
      expect.stringContaining("never loads src/a/sum.ts"),
    ]);
  });

  it("rejects .tsx tests, which vitest would not run", () => {
    const errors = checkTestColocation(["/repo/src/a/View.test.tsx"], { exists: () => true });
    expect(errors.some((error) => error.includes("must be .ts files"))).toBe(true);
  });

  describe("a test loads the source it sits beside", () => {
    it("accepts a direct import, and one that arrives through another module", () => {
      expect(run('import { sum } from "./sum";', {})).toEqual([]);
      expect(
        run('import { total } from "./total";', {
          "src/a/total.ts": 'import { sum } from "./sum";\nexport const total = sum;',
        }),
      ).toEqual([]);
      expect(
        run('import { all } from "./all";', {
          "src/a/all.ts": 'export * from "./sum";',
        }),
      ).toEqual([]);
    });

    it("rejects a test that loads something else, or loads its neighbour only as a type", () => {
      const other = { "src/a/other.ts": "export const other = 1;" };
      expect(run('import { other } from "./other";', other)[0]).toContain(
        "never loads src/a/sum.ts",
      );
      expect(run('import type { sum } from "./sum";', {})).toHaveLength(1);
      expect(
        run('import { total } from "./total";', {
          "src/a/total.ts": 'import type { sum } from "./sum";\nexport const total = 1;',
        }),
      ).toHaveLength(1);
      expect(
        run('import { all } from "./all";', {
          "src/a/all.ts": 'export type { sum } from "./sum";\nexport const all = 1;',
        }),
      ).toHaveLength(1);
      expect(run("export {};", {})).toHaveLength(1);
    });

    it("stops on modules that import each other", () => {
      expect(
        run('import { a } from "./a";', {
          "src/a/a.ts": 'import { b } from "./b";\nexport const a = b;',
          "src/a/b.ts": 'import { a } from "./a";\nexport const b = a;',
        }),
      ).toHaveLength(1);
    });
  });
});
