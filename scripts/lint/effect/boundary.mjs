import { walkAst } from "../shared/ast.mjs";
import { loadLayerConfig } from "../shared/config.mjs";

const layers = loadLayerConfig();
const HANDLER_SEGMENTS = new Set(layers.handler_segments ?? []);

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
