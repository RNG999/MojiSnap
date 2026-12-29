import { walkAst } from "../shared/ast.mjs";
import { loadRuleConfig } from "../shared/config.mjs";

const { options } = loadRuleConfig(import.meta.url);
const CONTENT_ENTRYPOINT_DIR = options.content_entrypoint_dir;
const VIEW_DIRS = options.view_dirs ?? [];
const FORBIDDEN_DOM_METHODS = new Set(["focus", "blur"]);
const GLOBAL_EVENT_TARGETS = new Set(["window", "document"]);

function isKeyPropertyAccess(node) {
  return (
    node?.type === "MemberExpression" &&
    !node.computed &&
    node.property?.type === "Identifier" &&
    node.property.name === "key"
  );
}

function isGlobalAddEventListener(node) {
  return (
    node.type === "CallExpression" &&
    node.callee?.type === "MemberExpression" &&
    !node.callee.computed &&
    node.callee.object?.type === "Identifier" &&
    GLOBAL_EVENT_TARGETS.has(node.callee.object.name) &&
    node.callee.property?.type === "Identifier" &&
    node.callee.property.name === "addEventListener"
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
        `${rel}: direct keyboard key branching in content entrypoint is forbidden (use resolveKeydownMsg instead)`,
      );
    }
  });
}

function checkViewGlobalListeners(rel, program, errors) {
  walkAst(program, (node) => {
    if (isGlobalAddEventListener(node)) {
      errors.push(
        `${rel}: ${node.callee.object.name}.addEventListener() is forbidden in View layer (wire global events in entrypoints/)`,
      );
    }
  });
}

/**
 * 1. content entrypoint では DOM フォーカス操作（focus/blur）と
 *    キーボード判定分岐（e.key === ...）の直書きを禁止する。
 * 2. View 層（widgets / shared/ui）では window/document.addEventListener を禁止する。
 */
export function checkContentEntrypointBoundary(parsedFiles) {
  const errors = [];
  for (const { rel, program } of parsedFiles) {
    if (rel.startsWith(CONTENT_ENTRYPOINT_DIR)) {
      checkContentEntrypoint(rel, program, errors);
    }
    if (VIEW_DIRS.some((dir) => rel.startsWith(dir))) {
      checkViewGlobalListeners(rel, program, errors);
    }
  }
  return errors;
}
