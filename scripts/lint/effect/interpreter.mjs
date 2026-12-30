import { collectReferences } from "../shared/ast.mjs";
import { createExceptionFilter } from "../shared/config.mjs";

const reportWithExceptions = createExceptionFilter(import.meta.url);
const INTERPRETER_NAMES = new Set(["interpretAsync", "interpretSync", "startProgram"]);

export function checkInterpreterBoundary(parsedFiles) {
  const errors = [];
  for (const { rel, program } of parsedFiles) {
    const fileErrors = [];
    for (const { name } of collectReferences(program)) {
      if (INTERPRETER_NAMES.has(name)) {
        fileErrors.push({
          kind: name,
          message: `${rel}: using ${name} is only allowed in boundary entrypoints`,
        });
      }
    }
    reportWithExceptions(rel, fileErrors, errors);
  }
  return errors;
}
