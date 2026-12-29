import { walkAst } from "../shared/ast.mjs";
import { createExceptionFilter } from "../shared/config.mjs";

const reportPrimitiveExceptions = createExceptionFilter(import.meta.url);

export function checkUiPrimitives(parsedFiles) {
  const errors = [];
  for (const { rel, program } of parsedFiles) {
    if (!rel.endsWith(".tsx")) {
      continue;
    }
    const fileErrors = [];
    walkAst(program, (node) => {
      if (
        node.type === "JSXOpeningElement" &&
        node.name?.type === "JSXIdentifier" &&
        node.name.name === "button"
      ) {
        fileErrors.push(
          `${rel}: raw <button> is forbidden outside shared/ui; use <Button> from shared/ui`,
        );
      }
    });
    reportPrimitiveExceptions(rel, fileErrors, errors);
  }
  return errors;
}
