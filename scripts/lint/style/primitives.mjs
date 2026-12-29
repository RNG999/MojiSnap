import { walkAst } from "../shared/ast.mjs";
import { UI_COMPONENTS_DIR as COMPONENTS_DIR } from "../shared/files.mjs";

const RAW_INTERACTIVE_TAGS = new Set(["button", "a", "input", "select", "textarea"]);

export function checkUiPrimitives(parsedFiles) {
  const errors = [];
  for (const { rel, program } of parsedFiles) {
    if (!rel.endsWith(".tsx") || rel.startsWith(COMPONENTS_DIR)) {
      continue;
    }
    walkAst(program, (node) => {
      if (
        node.type === "JSXOpeningElement" &&
        node.name?.type === "JSXIdentifier" &&
        RAW_INTERACTIVE_TAGS.has(node.name.name)
      ) {
        errors.push(
          `${rel}: raw <${node.name.name}> is forbidden outside ${COMPONENTS_DIR}; use a shared/ui component`,
        );
      }
    });
  }
  return errors;
}
