import path from "node:path";
import { ROOT_DIR, SRC_DIR } from "../shared/files.mjs";
import { collectModuleSources } from "../shared/imports.mjs";

const PATH_SPEC_RE = /^(?:\.{1,2}(?:\/|$)|\/|file:)/u;

function resolvesInsideSrc(rel, spec) {
  if (!spec.startsWith(".")) {
    return false;
  }
  const target = path.resolve(ROOT_DIR, path.dirname(rel), spec);
  return target === SRC_DIR || target.startsWith(`${SRC_DIR}${path.sep}`);
}

/** Code outside src/ is never linted, so production modules must not be able to reach it. */
export function checkImportContainment(parsedFiles) {
  const errors = [];
  for (const { rel, program } of parsedFiles) {
    for (const { spec } of collectModuleSources(program)) {
      if (spec === undefined) {
        errors.push(
          `${rel}: module specifier must be a static string (dynamic target is unlintable)`,
        );
      } else if (PATH_SPEC_RE.test(spec) && !resolvesInsideSrc(rel, spec)) {
        errors.push(`${rel}: production code cannot import "${spec}" from outside src/`);
      }
    }
  }
  return errors;
}
