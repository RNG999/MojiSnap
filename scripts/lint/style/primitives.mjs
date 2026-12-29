import { walkAst } from "../shared/ast.mjs";
import { loadRuleConfig } from "../shared/config.mjs";

const RAW_INTERACTIVE_TAGS = new Set(["button", "a", "input", "select", "textarea"]);
const { options } = loadRuleConfig(import.meta.url);
const COMPONENTS_DIR = options.components_dir;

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
