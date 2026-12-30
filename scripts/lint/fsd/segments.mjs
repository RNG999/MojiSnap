import fs from "node:fs";
import path from "node:path";
import { loadAllow } from "../shared/config.mjs";
import { SRC_DIR } from "../shared/files.mjs";

const allowedSegments = loadAllow(import.meta.url);

export function checkAppSegmentEntries(entries) {
  const errors = [];
  for (const entry of entries) {
    if (!entry.isDirectory()) {
      errors.push(
        `src/app/${entry.name}: files cannot be placed directly under src/app/ (use a standard segment)`,
      );
      continue;
    }
    if (!allowedSegments.has(entry.name)) {
      errors.push(
        `src/app/${entry.name}: non-standard FSD segment (allowed segments are listed in fsd/segments.toml)`,
      );
    }
  }
  return errors;
}

export function checkAppSegments() {
  const appDir = path.join(SRC_DIR, "app");
  if (!fs.existsSync(appDir)) {
    return [];
  }
  return checkAppSegmentEntries(fs.readdirSync(appDir, { withFileTypes: true }));
}
