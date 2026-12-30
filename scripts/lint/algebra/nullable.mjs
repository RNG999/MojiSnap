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
    reportUndefinedExceptions(rel, undefinedErrors, errors);
  }
  return errors;
}
