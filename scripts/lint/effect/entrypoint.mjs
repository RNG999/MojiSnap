import { walkAst } from "../shared/ast.mjs";
import { createExceptionFilter, loadRuleConfig } from "../shared/config.mjs";

const { options } = loadRuleConfig(import.meta.url);
const CONTENT_ENTRYPOINT_DIR = options.content_entrypoint_dir;
const reportDomExceptions = createExceptionFilter(import.meta.url);
const FORBIDDEN_DOM_METHODS = new Set(["focus", "blur"]);
const GLOBAL_DOM_OBJECTS = new Set(["window", "document"]);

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
        `${rel}: direct keyboard key branching in content entrypoint is forbidden (use resolveKeydownMsg instead)`,
      );
    }
  });
}

function checkTsxDomPurity(rel, program, domErrors) {
  walkAst(program, (node) => {
    if (
      node.type === "MemberExpression" &&
      node.object?.type === "Identifier" &&
      GLOBAL_DOM_OBJECTS.has(node.object.name)
    ) {
      const prop = node.property?.type === "Identifier" ? `.${node.property.name}` : "";
      domErrors.push(
        `${rel}: direct ${node.object.name}${prop} access is forbidden in .tsx UI files (inject values/handlers from entrypoint)`,
      );
    }
  });
}

/**
 * 1. content entrypoint では DOM フォーカス操作（focus/blur）と
 *    キーボード判定分岐（e.key === ...）の直書きを禁止する。
 * 2. 全 .tsx UI ファイルでの window / document 直接参照を禁止する（mount 境界のみ [exceptions]）。
 */
export function checkContentEntrypointBoundary(parsedFiles) {
  const errors = [];
  for (const { rel, program } of parsedFiles) {
    if (rel.startsWith(CONTENT_ENTRYPOINT_DIR)) {
      checkContentEntrypoint(rel, program, errors);
    }
    if (rel.endsWith(".tsx")) {
      const domErrors = [];
      checkTsxDomPurity(rel, program, domErrors);
      reportDomExceptions(rel, domErrors, errors);
    }
  }
  return errors;
}
