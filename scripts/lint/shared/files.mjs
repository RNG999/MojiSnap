import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const sharedDir = path.dirname(fileURLToPath(import.meta.url));
export const ROOT_DIR = path.resolve(sharedDir, "../../..");
export const SRC_DIR = path.join(ROOT_DIR, "src");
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
