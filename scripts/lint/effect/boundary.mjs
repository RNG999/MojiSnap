import { walkAst } from "../shared/ast.mjs";
import { loadRuleConfig } from "../shared/config.mjs";

const config = loadRuleConfig(import.meta.url);
const HANDLER_SEGMENTS = new Set(config.options?.handler_segments ?? []);

function isHandlerLayer(rel) {
  return rel.split("/").some((part) => HANDLER_SEGMENTS.has(part));
}

export function checkHandlerBoundary(parsedFiles) {
  const errors = [];
  for (const { rel, program } of parsedFiles) {
    if (isHandlerLayer(rel)) {
      continue;
    }
    walkAst(program, (node) => {
      if (node.type !== "ImportDeclaration") {
        return;
      }
      const spec = node.source?.value;
      if (typeof spec === "string" && spec.startsWith(".") && /(?:^|\/)api(?:\/|$)/u.test(spec)) {
        errors.push(`${rel}: non-handler layer cannot import handler layer "${spec}"`);
      }
    });
  }
  return errors;
}
