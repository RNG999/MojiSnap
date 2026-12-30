import path from "node:path";
import { describe, expect, it } from "vitest";
import { ROOT_DIR } from "../shared/files.mjs";
import { checkTestColocation } from "./colocation.mjs";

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

  it("rejects .tsx tests, which vitest would not run", () => {
    const errors = checkTestColocation(["/repo/src/a/View.test.tsx"], { exists: () => true });
    expect(errors.some((error) => error.includes("must be .ts files"))).toBe(true);
  });
});
