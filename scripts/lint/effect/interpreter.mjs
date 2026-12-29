import { walkAst } from "../shared/ast.mjs";
import { loadExceptionSet } from "../shared/config.mjs";

const ALLOWED_INTERPRETER_FILES = loadExceptionSet(import.meta.url);

const INTERPRETER_NAMES = new Set(["interpretAsync", "interpretSync", "startProgram"]);

export function checkInterpreterBoundary(parsedFiles) {
  const errors = [];
  for (const { rel, program } of parsedFiles) {
    if (ALLOWED_INTERPRETER_FILES.has(rel)) {
      continue;
    }
    walkAst(program, (node) => {
      if (
        node.type === "CallExpression" &&
        node.callee?.type === "Identifier" &&
        INTERPRETER_NAMES.has(node.callee.name)
      ) {
        errors.push(
          `${rel}: ${node.callee.name}() を実行できません（解釈は許可された api / entrypoint 境界のみ）`,
        );
      }
    });
  }
  return errors;
}
