import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const sharedDir = path.dirname(fileURLToPath(import.meta.url));
export const ROOT_DIR = path.resolve(sharedDir, "../../..");
export const SRC_DIR = path.join(ROOT_DIR, "src");
export const E2E_DIR = path.join(ROOT_DIR, "e2e");
export const LINT_DIR = path.join(ROOT_DIR, "scripts/lint");
export const ENTRYPOINTS_DIR = "src/app/entrypoints/";
export const APP_API_DIR = "src/app/api/";
export const FEATURES_DIR = "src/features/";
export const CONTENT_ENTRYPOINT_DIR = "src/app/entrypoints/content/";
export const HANDLER_SEGMENTS = new Set(["api", "entrypoints"]);
export const ANY_TEST_RE = /\.(test|pbt|fuzz|e2e)\.(ts|tsx)$/u;

export function walkFiles(dir, acc = []) {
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
