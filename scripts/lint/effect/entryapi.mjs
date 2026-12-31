import path from "node:path";
import { createExceptionFilter, loadAllow } from "../shared/config.mjs";
import { APP_API_DIR, ENTRYPOINTS_DIR, FEATURES_DIR } from "../shared/files.mjs";
import { collectModuleSources } from "../shared/imports.mjs";

const reportWithExceptions = createExceptionFilter(import.meta.url);
const handlerModules = loadAllow(import.meta.url);
const HINT = "dispatch a message and let a handler do it";
const HANDLER_ONLY_DIRS = [APP_API_DIR, FEATURES_DIR];

/**
 * An entrypoint reaches the app's api layer and the features only through the handlers it hands
 * to the program: calling them directly would skip update and the command programs.
 */
export function checkEntrypointApiImports(parsedFiles) {
  const errors = [];
  for (const { rel, program } of parsedFiles) {
    if (!rel.startsWith(ENTRYPOINTS_DIR)) {
      continue;
    }
    const fileErrors = [];
    for (const { spec } of collectModuleSources(program)) {
      if (spec === undefined) {
        errors.push(`${rel}: an import that cannot be decided statically is forbidden here`);
        continue;
      }
      const target = path.posix.normalize(path.posix.join(path.posix.dirname(rel), spec));
      if (HANDLER_ONLY_DIRS.some((dir) => target.startsWith(dir)) && !handlerModules.has(target)) {
        fileErrors.push({ kind: target, message: `${rel}: imports ${target} (${HINT})` });
      }
    }
    reportWithExceptions(rel, fileErrors, errors);
  }
  return errors;
}
