import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(scriptDir, "../..");
const srcDir = path.join(rootDir, "src");

const ALLOWED_APP_SEGMENTS = new Set([
  "api",
  "entrypoints",
  "model",
  "providers",
  "routes",
  "styles",
]);
const CO_LOCATED_TEST_RE = /\.(test|pbt|fuzz)\.(ts|tsx)$/u;

const errors = [];

function checkAppSegments() {
  const appDir = path.join(srcDir, "app");
  if (!fs.existsSync(appDir)) {
    return;
  }
  for (const entry of fs.readdirSync(appDir, { withFileTypes: true })) {
    if (!entry.isDirectory()) {
      errors.push(
        `src/app/${entry.name}: src/app/ 直下にファイルは置けません（標準セグメント配下に配置してください）`,
      );
      continue;
    }
    if (!ALLOWED_APP_SEGMENTS.has(entry.name)) {
      errors.push(
        `src/app/${entry.name}: FSD 標準外のセグメント名です（許可: ${[...ALLOWED_APP_SEGMENTS].join(", ")}）`,
      );
    }
  }
}

function walkFiles(dir, acc = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkFiles(full, acc);
    } else {
      acc.push(full);
    }
  }
  return acc;
}

function checkTestColocation() {
  if (fs.existsSync(path.join(rootDir, "tests"))) {
    errors.push(
      "tests/: トップレベル tests/ は禁止です。対象ファイルの隣に 1対N で配置してください",
    );
  }

  for (const full of walkFiles(srcDir)) {
    const rel = path.relative(rootDir, full);

    if (rel.endsWith(".e2e.ts")) {
      if (!rel.startsWith("src/app/entrypoints/")) {
        errors.push(`${rel}: E2E テストは src/app/entrypoints/ 配下に配置してください`);
      }
      continue;
    }

    const match = CO_LOCATED_TEST_RE.exec(rel);
    if (!match) {
      continue;
    }
    const base = full.replace(CO_LOCATED_TEST_RE, "");
    const hasSource = fs.existsSync(`${base}.ts`) || fs.existsSync(`${base}.tsx`);
    if (!hasSource) {
      errors.push(
        `${rel}: 対応する実装ファイル（${path.relative(rootDir, base)}.ts{,x}）が存在しません（1対N 対応違反）`,
      );
    }
  }
}

checkAppSegments();
checkTestColocation();

if (errors.length > 0) {
  console.error("[lint:structure] Structure lint failed:");
  for (const msg of errors) {
    console.error(`  - ${msg}`);
  }
  process.exit(1);
}

console.log("[lint:structure] OK (app segments & 1:N test colocation verified)");
