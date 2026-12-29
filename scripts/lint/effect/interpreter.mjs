import { walkAst } from "../shared/ast.mjs";
import { createExceptionFilter } from "../shared/config.mjs";

const reportWithExceptions = createExceptionFilter(import.meta.url);
const INTERPRETER_NAMES = new Set(["interpretAsync", "interpretSync", "startProgram"]);

export function checkInterpreterBoundary(parsedFiles) {
  const errors = [];
  for (const { rel, program } of parsedFiles) {
    const fileErrors = [];
    walkAst(program, (node) => {
      if (
        node.type === "CallExpression" &&
        node.callee?.type === "Identifier" &&
        INTERPRETER_NAMES.has(node.callee.name)
      ) {
        fileErrors.push(
          `${rel}: calling ${node.callee.name}() is only allowed in boundary entrypoints`,
        );
      }
    });
    reportWithExceptions(rel, fileErrors, errors);
  }
  return errors;
}
