import { walkAst } from "../shared/ast.mjs";
import { createExceptionFilter } from "../shared/config.mjs";

const reportUndefinedExceptions = createExceptionFilter(import.meta.url);

function hasUndefinedUnionMember(typeNode) {
  if (!typeNode || typeof typeNode !== "object") {
    return false;
  }
  if (typeNode.type === "TSUnionType") {
    return typeNode.types.some((t) => t.type === "TSUndefinedKeyword");
  }
  if (
    typeNode.type === "TSTypeReference" &&
    typeNode.typeName?.type === "Identifier" &&
    typeNode.typeName.name === "Promise"
  ) {
    const inner = typeNode.typeArguments?.params?.[0] ?? typeNode.typeParameters?.params?.[0];
    return hasUndefinedUnionMember(inner);
  }
  return false;
}

function checkUnionType(rel, node, errors, undefinedErrors) {
  if (node.types.some((t) => t.type === "TSNullKeyword")) {
    errors.push(`${rel}: "null" type union is forbidden (use Maybe<T>)`);
  }
  if (node.types.some((t) => t.type === "TSUndefinedKeyword")) {
    undefinedErrors.push({
      kind: "| undefined",
      message: `${rel}: "| undefined" union is forbidden (use Maybe<T>)`,
    });
  }
}

function keyName(node) {
  return node.key?.name ?? node.key?.value;
}

/** Type name → keys that a destructured parameter of that type gives a default value. */
function collectDefaultedKeys(program) {
  const defaulted = new Map();
  walkAst(program, (node) => {
    const annotation =
      node.type === "ObjectPattern" ? node.typeAnnotation?.typeAnnotation : undefined;
    if (!annotation) {
      return;
    }
    const owner = annotation.type === "TSTypeReference" ? annotation.typeName?.name : annotation;
    const keys = defaulted.get(owner) ?? new Set();
    for (const property of node.properties) {
      if (property.value?.type === "AssignmentPattern") {
        keys.add(keyName(property));
      }
    }
    defaulted.set(owner, keys);
  });
  return defaulted;
}

function ownerOfMembers(node) {
  if (node.type === "TSInterfaceDeclaration") {
    return { owner: node.id.name, members: node.body.body };
  }
  if (node.type === "TSTypeAliasDeclaration" && node.typeAnnotation.type === "TSTypeLiteral") {
    return { owner: node.id.name, members: node.typeAnnotation.members };
  }
  if (node.type === "TSTypeLiteral") {
    return { owner: node, members: node.members };
  }
  return undefined;
}

/**
 * `name?: T` hides an absent value behind undefined. It is allowed only where the language fills
 * the gap: a property that a destructured parameter of the same file gives a default value.
 */
function collectOptionalErrors(rel, program) {
  const found = [];
  const defaulted = collectDefaultedKeys(program);
  const judged = new Set();
  walkAst(program, (node) => {
    const typed = ownerOfMembers(node);
    for (const member of typed?.members ?? []) {
      if (member.optional !== true || judged.has(member)) {
        continue;
      }
      judged.add(member);
      if (!defaulted.get(typed.owner)?.has(keyName(member))) {
        found.push({
          kind: "?:",
          message: `${rel}: optional property "${keyName(member)}?" has no default value (make it required, give it a default in the destructured parameter, or use Maybe<T>)`,
        });
      }
    }
    if (node.type === "Identifier" && node.optional === true) {
      found.push({
        kind: "?:",
        message: `${rel}: optional parameter "${node.name}?" is forbidden (give it a default value, or take Maybe<T>)`,
      });
    }
  });
  return found;
}

export function checkNoNullable(parsedFiles) {
  const errors = [];
  for (const { rel, program } of parsedFiles) {
    const undefinedErrors = [];
    walkAst(program, (node) => {
      if (node.type === "TSUnionType") {
        checkUnionType(rel, node, errors, undefinedErrors);
      } else if (
        node.type === "FunctionDeclaration" ||
        node.type === "FunctionExpression" ||
        node.type === "ArrowFunctionExpression"
      ) {
        if (hasUndefinedUnionMember(node.returnType?.typeAnnotation)) {
          errors.push(`${rel}: "| undefined" return type is forbidden (return Maybe<T>)`);
        }
      }
    });
    undefinedErrors.push(...collectOptionalErrors(rel, program));
    reportUndefinedExceptions(rel, undefinedErrors, errors);
  }
  return errors;
}
