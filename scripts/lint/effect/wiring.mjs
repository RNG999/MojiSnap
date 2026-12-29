import { walkAst } from "../shared/ast.mjs";
import { loadRuleConfig } from "../shared/config.mjs";

const config = loadRuleConfig(import.meta.url);
const SHELL_SEGMENTS = new Set(config.options?.shell_segments ?? []);
const FREER_CONSTRUCTORS = new Set([
  "pure",
  "perform",
  "flatMap",
  "subst",
  "composeWire",
  "createWire",
]);
const PERFORM_WRAPPER_RE = /^[a-z]+Perform$/u;

function isFreerConstructor(name) {
  return FREER_CONSTRUCTORS.has(name) || PERFORM_WRAPPER_RE.test(name);
}

function isShellLayer(rel) {
  return rel.split("/").some((part) => SHELL_SEGMENTS.has(part));
}

export function checkWiringBoundary(parsedFiles) {
  const errors = [];
  for (const { rel, program } of parsedFiles) {
    if (!isShellLayer(rel)) {
      continue;
    }
    walkAst(program, (node) => {
      if (
        node.type === "CallExpression" &&
        node.callee?.type === "Identifier" &&
        isFreerConstructor(node.callee.name)
      ) {
        errors.push(
          `${rel}: handler/shell layer cannot construct Freer trees with "${node.callee.name}()" (build programs in model/)`,
        );
      }
    });
  }
  return errors;
}
