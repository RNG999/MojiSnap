import { walkAst } from "../shared/ast.mjs";
import { createExceptionFilter, loadAllow } from "../shared/config.mjs";

const reportStrictExceptions = createExceptionFilter(import.meta.url);

const GLOBAL_BANNED_ARRAY_METHODS = new Set([
  "sort",
  "reverse",
  "splice",
  "pop",
  "shift",
  "unshift",
]);

const BOUNDARY_ONLY_ARRAY_METHODS = new Set(["push", "fill", "copyWithin"]);
/** Map and Set change in place through these; build a new one from entries instead. */
const COLLECTION_MUTATORS = new Set(["set", "add", "delete", "clear"]);

/** Objects whose `.set()` and the like are not a Map or Set changing in place. */
const otherReceivers = loadAllow(import.meta.url);

function isOtherReceiver(callee) {
  let root = callee;
  while (root?.type === "MemberExpression") {
    root = root.object;
  }
  return root?.type === "Identifier" && otherReceivers.has(root.name);
}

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
    errors.push(`${rel}: mutating "delete" operator is forbidden`);
  }
  if (isObjectAssignCall(node)) {
    errors.push(`${rel}: mutating Object.assign is forbidden (use object spread)`);
  }
  if (node.type === "CallExpression") {
    const method = getMethodName(node.callee);
    if (GLOBAL_BANNED_ARRAY_METHODS.has(method)) {
      errors.push(`${rel}: mutating array method .${method}() is forbidden`);
    }
  }
}

function checkStrictImmutability(rel, node, strictErrors) {
  if (node.type === "VariableDeclaration" && node.kind === "let") {
    strictErrors.push({
      kind: "let",
      message: `${rel}: "let" reassignment is forbidden (use "const")`,
    });
  }
  if (node.type === "UpdateExpression") {
    strictErrors.push({
      kind: node.operator,
      message: `${rel}: mutating update operator "${node.operator}" is forbidden`,
    });
  }
  if (node.type === "AssignmentExpression" && node.left?.type === "MemberExpression") {
    strictErrors.push({
      kind: "assign",
      message: `${rel}: mutating property/element assignment is forbidden`,
    });
  }
  if (node.type === "CallExpression") {
    const method = getMethodName(node.callee);
    if (BOUNDARY_ONLY_ARRAY_METHODS.has(method)) {
      strictErrors.push({
        kind: method,
        message: `${rel}: mutating array method .${method}() is forbidden`,
      });
    }
    if (COLLECTION_MUTATORS.has(method) && !isOtherReceiver(node.callee)) {
      strictErrors.push({
        kind: `.${method}()`,
        message: `${rel}: mutating Map/Set method .${method}() is forbidden (build a new Map/Set from entries)`,
      });
    }
  }
  if (node.type === "TSPropertySignature" && !node.readonly) {
    const keyName = node.key?.name ?? "";
    strictErrors.push({
      kind: "mutable property",
      message: `${rel}: property "${keyName}" must be marked readonly`,
    });
  }
}

export function checkImmutability(parsedFiles) {
  const errors = [];
  for (const { rel, program } of parsedFiles) {
    const strictErrors = [];
    walkAst(program, (node) => {
      checkGlobalImmutability(rel, node, errors);
      checkStrictImmutability(rel, node, strictErrors);
    });
    reportStrictExceptions(rel, strictErrors, errors);
  }
  return errors;
}
