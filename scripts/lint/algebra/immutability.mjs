import { walkAst } from "../shared/ast.mjs";
import { loadExceptionSet } from "../shared/config.mjs";

const MUTABLE_BOUNDARY_FILES = loadExceptionSet(import.meta.url);

const GLOBAL_BANNED_ARRAY_METHODS = new Set([
  "sort",
  "reverse",
  "splice",
  "pop",
  "shift",
  "unshift",
]);

const BOUNDARY_ONLY_ARRAY_METHODS = new Set(["push", "fill", "copyWithin"]);

function getMethodName(callee) {
  if (callee?.type === "MemberExpression" && callee.property?.type === "Identifier") {
    return callee.property.name;
  }
  return "";
}

function isObjectAssignCall(node) {
  return (
    node.type === "CallExpression" &&
    node.callee?.type === "MemberExpression" &&
    node.callee.object?.type === "Identifier" &&
    node.callee.object.name === "Object" &&
    node.callee.property?.type === "Identifier" &&
    node.callee.property.name === "assign"
  );
}

function checkGlobalImmutability(rel, node, errors) {
  if (node.type === "UnaryExpression" && node.operator === "delete") {
    errors.push(`${rel}: delete 演算子による破壊的変更は禁止です`);
  }
  if (isObjectAssignCall(node)) {
    errors.push(
      `${rel}: Object.assign による破壊的マージは禁止です（スプレッド構文を使ってください）`,
    );
  }
  if (node.type === "CallExpression") {
    const method = getMethodName(node.callee);
    if (GLOBAL_BANNED_ARRAY_METHODS.has(method)) {
      errors.push(`${rel}: 破壊的メソッド .${method}() は禁止です（非破壊版を使ってください）`);
    }
  }
}

function checkStrictImmutability(rel, node, errors) {
  if (node.type === "VariableDeclaration" && node.kind === "let") {
    errors.push(`${rel}: let による再代入は禁止です（const を使ってください）`);
  }
  if (node.type === "UpdateExpression") {
    errors.push(`${rel}: ${node.operator} による破壊的インクリメント/デクリメントは禁止です`);
  }
  if (node.type === "AssignmentExpression" && node.left?.type === "MemberExpression") {
    errors.push(`${rel}: プロパティ/配列への破壊的代入は禁止です`);
  }
  if (node.type === "CallExpression") {
    const method = getMethodName(node.callee);
    if (BOUNDARY_ONLY_ARRAY_METHODS.has(method)) {
      errors.push(`${rel}: 破壊的メソッド .${method}() は禁止です`);
    }
  }
  if (node.type === "TSPropertySignature" && !node.readonly) {
    const keyName = node.key?.name ?? "";
    errors.push(`${rel}: プロパティ "${keyName}" には readonly を付けてください`);
  }
}

export function checkImmutability(parsedFiles) {
  const errors = [];
  for (const { rel, program } of parsedFiles) {
    const isBoundary = MUTABLE_BOUNDARY_FILES.has(rel);
    walkAst(program, (node) => {
      checkGlobalImmutability(rel, node, errors);
      if (!isBoundary) {
        checkStrictImmutability(rel, node, errors);
      }
    });
  }
  return errors;
}
