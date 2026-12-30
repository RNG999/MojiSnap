import { walkAst } from "../shared/ast.mjs";
import { createExceptionFilter } from "../shared/config.mjs";

const reportWithExceptions = createExceptionFilter(import.meta.url);
const INTERPRETER_NAMES = new Set(["interpretAsync", "interpretSync", "startProgram"]);

export function checkInterpreterBoundary(parsedFiles) {
  const errors = [];
  for (const { rel, program } of parsedFiles) {
    const fileErrors = [];
    walkAst(program, (node) => {
      if (node.type !== "CallExpression" || node.callee?.type !== "Identifier") {
        return;
      }
      const name = node.callee.name;
      if (!INTERPRETER_NAMES.has(name)) {
        return;
      }
      fileErrors.push({
        kind: name,
        message: `${rel}: calling ${name}() is only allowed in boundary entrypoints`,
      });
    });
    reportWithExceptions(rel, fileErrors, errors);
  }
  return errors;
}
