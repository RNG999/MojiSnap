import { walkAst } from "../shared/ast.mjs";
import { loadRuleConfig } from "../shared/config.mjs";

const { options } = loadRuleConfig(import.meta.url);
const CONTENT_ENTRYPOINT_DIR = options.content_entrypoint_dir;
const FORBIDDEN_DOM_METHODS = new Set(["focus", "blur"]);

function isKeyPropertyAccess(node) {
  return (
    node?.type === "MemberExpression" &&
    !node.computed &&
    node.property?.type === "Identifier" &&
    node.property.name === "key"
  );
}

/**
 * content entrypoint では DOM フォーカス操作（focus/blur）と
 * キーボード判定分岐（e.key === ...）の直書きを禁止し、
 * resolveKeydownMsg -> ContentCmd -> createContentInterpreter 境界を強制する。
 */
export function checkContentEntrypointBoundary(parsedFiles) {
  const errors = [];
  for (const { rel, program } of parsedFiles) {
    if (!rel.startsWith(CONTENT_ENTRYPOINT_DIR)) {
      continue;
    }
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
          `${rel}: direct keyboard key branching in content entrypoint is forbidden (use resolveKeydownMsg instead)`,
        );
      }
    });
  }
  return errors;
}
