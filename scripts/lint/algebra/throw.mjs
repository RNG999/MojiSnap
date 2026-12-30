import { walkAst } from "../shared/ast.mjs";
import { createExceptionFilter } from "../shared/config.mjs";

const reportWithExceptions = createExceptionFilter(import.meta.url);

export function checkNoThrow(parsedFiles) {
  const errors = [];
  for (const { rel, program } of parsedFiles) {
    const fileErrors = [];
    walkAst(program, (node) => {
      if (node.type === "ThrowStatement") {
        fileErrors.push({
          kind: "throw",
          message: `${rel}: throw statement is forbidden (return Result<T, E>)`,
        });
      }
    });
    reportWithExceptions(rel, fileErrors, errors);
  }
  return errors;
}
