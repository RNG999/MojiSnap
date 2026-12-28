import fs from "node:fs";
import path from "node:path";
import { ROOT_DIR } from "../shared/files.mjs";

const CO_LOCATED_TEST_RE = /\.(test|pbt|fuzz)\.(ts|tsx)$/u;

export function checkTestColocation(allFiles) {
  const errors = [];
  if (fs.existsSync(path.join(ROOT_DIR, "tests"))) {
    errors.push(
      "tests/: トップレベル tests/ は禁止です。対象ファイルの隣に 1対N で配置してください",
    );
  }

  for (const full of allFiles) {
    const rel = path.relative(ROOT_DIR, full);
    if (rel.endsWith(".e2e.ts")) {
      if (!rel.startsWith("src/app/entrypoints/")) {
        errors.push(`${rel}: E2E テストは src/app/entrypoints/ 配下に配置してください`);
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
        `${rel}: 対応する実装ファイル（${path.relative(ROOT_DIR, base)}.ts{,x}）が存在しません（1対N 対応違反）`,
      );
    }
  }
  return errors;
}
