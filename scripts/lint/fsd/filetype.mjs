import path from "node:path";
import { loadAllow } from "../shared/config.mjs";
import { ROOT_DIR } from "../shared/files.mjs";

const lintedExtensions = loadAllow(import.meta.url);

/** Other rules only parse .ts/.tsx, so anything else under src/ would silently escape all of them. */
export function checkSourceFileTypes(allFiles) {
  return allFiles
    .map((full) => path.relative(ROOT_DIR, full))
    .filter((rel) => !lintedExtensions.some((extension) => rel.endsWith(extension)))
    .map((rel) => `${rel}: only .ts/.tsx files are allowed under src/ (others escape every lint)`);
}
