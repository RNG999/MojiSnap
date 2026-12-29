import fs from "node:fs";
import path from "node:path";
import { loadRuleConfig } from "../shared/config.mjs";
import { ROOT_DIR } from "../shared/files.mjs";

const config = loadRuleConfig(import.meta.url);
const E2E_DIR = config.options?.e2e_dir ?? "";

const CO_LOCATED_TEST_RE = /\.(test|pbt|fuzz)\.(ts|tsx)$/u;

export function checkTestColocation(allFiles) {
  const errors = [];
  if (fs.existsSync(path.join(ROOT_DIR, "tests"))) {
    errors.push("tests/: top-level tests/ directory is forbidden (co-locate tests beside sources)");
  }

  for (const full of allFiles) {
    const rel = path.relative(ROOT_DIR, full);
    if (rel.endsWith(".e2e.ts")) {
      if (!rel.startsWith(E2E_DIR)) {
        errors.push(`${rel}: E2E tests must live under ${E2E_DIR}`);
      }
      continue;
    }

    if (!CO_LOCATED_TEST_RE.test(rel)) {
      continue;
    }
    const base = full.replace(CO_LOCATED_TEST_RE, "");
    const hasSource = fs.existsSync(`${base}.ts`) || fs.existsSync(`${base}.tsx`);
    if (!hasSource) {
      errors.push(
        `${rel}: missing co-located implementation file (${path.relative(ROOT_DIR, base)}.ts{,x})`,
      );
    }
  }
  return errors;
}
