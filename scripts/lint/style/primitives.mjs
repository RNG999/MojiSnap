import { walkAst } from "../shared/ast.mjs";
import { createExceptionFilter } from "../shared/config.mjs";

const reportWithExceptions = createExceptionFilter(import.meta.url);
const RAW_INTERACTIVE_TAGS = new Set(["button", "a", "input", "select", "textarea"]);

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
        RAW_INTERACTIVE_TAGS.has(node.name.name)
      ) {
        fileErrors.push({
          kind: node.name.name,
          message: `${rel}: raw <${node.name.name}> is forbidden; use a shared/ui component`,
        });
      }
    });
    reportWithExceptions(rel, fileErrors, errors);
  }
  return errors;
}
