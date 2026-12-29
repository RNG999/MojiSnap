import { walkAst } from "../shared/ast.mjs";
import { createExceptionFilter, loadLayerConfig } from "../shared/config.mjs";

const ENTRYPOINTS_DIR = loadLayerConfig().entrypoints_dir ?? "";
const reportWithExceptions = createExceptionFilter(import.meta.url);
const INTERPRETER_NAMES = new Set(["interpretAsync", "interpretSync", "startProgram"]);

export function checkInterpreterBoundary(parsedFiles) {
  const errors = [];
  for (const { rel, program } of parsedFiles) {
    const fileErrors = [];
    const isEntrypoint = Boolean(ENTRYPOINTS_DIR) && rel.startsWith(ENTRYPOINTS_DIR);
    walkAst(program, (node) => {
      if (node.type !== "CallExpression" || node.callee?.type !== "Identifier") {
        return;
      }
      const name = node.callee.name;
      if (!INTERPRETER_NAMES.has(name)) {
        return;
      }
      if (isEntrypoint && name === "startProgram") {
        return;
      }
      fileErrors.push(`${rel}: calling ${name}() is only allowed in boundary entrypoints`);
    });
    reportWithExceptions(rel, fileErrors, errors);
  }
  return errors;
}
