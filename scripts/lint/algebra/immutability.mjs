import { walkAst } from "../shared/ast.mjs";
import { usesOfGlobal } from "../shared/uses.mjs";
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
const COLLECTION_MUTATORS = new Set(["set", "add", "delete", "clear"]);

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

function checkGlobalImmutability(rel, node, errors) {
  if (node.type === "TSMappedType" && node.readonly === "-") {
    errors.push(
      `${rel}: "-readonly" is forbidden (it makes a type through which a constant can be written to)`,
    );
  }
  if (node.type === "UnaryExpression" && node.operator === "delete") {
    errors.push(`${rel}: mutating "delete" operator is forbidden`);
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
    errors.push(
      ...usesOfGlobal(program, ["Object", "assign"]).map(
        () => `${rel}: mutating Object.assign is forbidden (use object spread)`,
      ),
    );
    walkAst(program, (node) => {
      checkGlobalImmutability(rel, node, errors);
      checkStrictImmutability(rel, node, strictErrors);
    });
    reportStrictExceptions(rel, strictErrors, errors);
  }
  return errors;
}
