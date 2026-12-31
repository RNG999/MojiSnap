import { createExceptionFilter, loadAllow } from "../shared/config.mjs";
import { collectGlobalUses } from "../shared/globals.mjs";

const reportWithExceptions = createExceptionFilter(import.meta.url);
const judged = loadAllow(import.meta.url);
const HINT = "take it from the environment the handler is given";

/**
 * A handler may read the outside world only through its environment. In the api layer every
 * global is forbidden unless the .toml names it: stateless built-ins, and the globals that
 * effect/io and effect/purity already judge.
 */
export function checkAmbientGlobals(parsedFiles) {
  const errors = [];
  for (const { rel, program } of parsedFiles) {
    if (!rel.split("/").includes("api")) {
      continue;
    }
    const fileErrors = [];
    for (const { path } of collectGlobalUses(program)) {
      const [name = "globalThis"] = path;
      if (!judged.has(name)) {
        fileErrors.push({ kind: name, message: `${rel}: ambient global "${name}" (${HINT})` });
      }
    }
    reportWithExceptions(rel, fileErrors, errors);
  }
  return errors;
}
