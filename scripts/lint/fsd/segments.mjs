import fs from "node:fs";
import path from "node:path";
import { SRC_DIR } from "../shared/files.mjs";

const ALLOWED_APP_SEGMENTS = new Set([
  "api",
  "entrypoints",
  "model",
  "providers",
  "routes",
  "styles",
]);

export function checkAppSegments() {
  const errors = [];
  const appDir = path.join(SRC_DIR, "app");
  if (!fs.existsSync(appDir)) {
    return errors;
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
  return errors;
}
