import path from "node:path";
import { ROOT_DIR } from "../shared/files.mjs";

const LINTED_EXTENSION_RE = /\.tsx?$/u;

/** Other rules only parse .ts/.tsx, so anything else under src/ would silently escape all of them. */
export function checkSourceFileTypes(allFiles) {
  return allFiles
    .map((full) => path.relative(ROOT_DIR, full))
    .filter((rel) => !LINTED_EXTENSION_RE.test(rel))
    .map((rel) => `${rel}: only .ts/.tsx files are allowed under src/ (others escape every lint)`);
}
