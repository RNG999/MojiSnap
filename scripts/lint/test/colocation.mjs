import fs from "node:fs";
import path from "node:path";
import { ROOT_DIR } from "../shared/files.mjs";

const CO_LOCATED_TEST_RE = /\.(test|pbt|fuzz)\.(ts|tsx)$/u;

export function checkTestColocation(allFiles, { exists = fs.existsSync } = {}) {
  const errors = [];
  if (exists(path.join(ROOT_DIR, "tests"))) {
    errors.push("tests/: top-level tests/ directory is forbidden (co-locate tests beside sources)");
  }

  for (const full of allFiles) {
    const rel = path.relative(ROOT_DIR, full);
    if (rel.endsWith(".e2e.ts")) {
      errors.push(`${rel}: E2E tests must live under top-level e2e/`);
      continue;
    }

    if (!CO_LOCATED_TEST_RE.test(rel)) {
      continue;
    }
    if (rel.endsWith(".tsx")) {
      errors.push(`${rel}: tests must be .ts files (vitest does not run .tsx tests here)`);
    }
    const base = full.replace(CO_LOCATED_TEST_RE, "");
    const hasSource = exists(`${base}.ts`) || exists(`${base}.tsx`);
    if (!hasSource) {
      errors.push(
        `${rel}: missing co-located implementation file (${path.relative(ROOT_DIR, base)}.ts{,x})`,
      );
    }
  }
  return errors;
}
