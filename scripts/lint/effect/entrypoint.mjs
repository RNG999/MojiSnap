import { walkAst } from "../shared/ast.mjs";
import { CONTENT_ENTRYPOINT_DIR } from "../shared/files.mjs";

const FORBIDDEN_DOM_METHODS = new Set(["focus", "blur"]);

function isKeyPropertyAccess(node) {
  return (
    node?.type === "MemberExpression" &&
    !node.computed &&
    node.property?.type === "Identifier" &&
    node.property.name === "key"
  );
}

function checkContentEntrypoint(rel, program, errors) {
  walkAst(program, (node) => {
    if (
      node.type === "CallExpression" &&
      node.callee?.type === "MemberExpression" &&
      !node.callee.computed &&
      node.callee.property?.type === "Identifier" &&
      FORBIDDEN_DOM_METHODS.has(node.callee.property.name)
    ) {
      errors.push(
        `${rel}: direct .${node.callee.property.name}() in content entrypoint is forbidden (emit a ContentCmd instead)`,
      );
    }
    if (
      node.type === "BinaryExpression" &&
      (node.operator === "===" || node.operator === "!==") &&
      (isKeyPropertyAccess(node.left) || isKeyPropertyAccess(node.right))
    ) {
      errors.push(
        `${rel}: direct keyboard key branching in content entrypoint is forbidden (use keydownToMsg instead)`,
      );
    }
  });
}

/** In the content entry point, focus changes are commands and key presses go through keydownToMsg. */
export function checkContentEntrypointBoundary(parsedFiles) {
  const errors = [];
  for (const { rel, program } of parsedFiles) {
    if (rel.startsWith(CONTENT_ENTRYPOINT_DIR)) {
      checkContentEntrypoint(rel, program, errors);
    }
  }
  return errors;
}
