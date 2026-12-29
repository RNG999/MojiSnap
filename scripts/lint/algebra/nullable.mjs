import { walkAst } from "../shared/ast.mjs";
import { loadExceptionSet } from "../shared/config.mjs";

const ALLOWED_UNDEFINED_FILES = loadExceptionSet(import.meta.url);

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

function checkUnionType(rel, node, allowUndefined, errors) {
  if (node.types.some((t) => t.type === "TSNullKeyword")) {
    errors.push(`${rel}: null 型ユニオンは禁止です（Maybe<T> を使用してください）`);
  }
  if (!allowUndefined && node.types.some((t) => t.type === "TSUndefinedKeyword")) {
    errors.push(`${rel}: '| undefined' は禁止です（Maybe<T> を使用してください）`);
  }
}

export function checkNoNullable(parsedFiles) {
  const errors = [];
  for (const { rel, program } of parsedFiles) {
    const allowUndefined = ALLOWED_UNDEFINED_FILES.has(rel);

    walkAst(program, (node) => {
      if (node.type === "TSUnionType") {
        checkUnionType(rel, node, allowUndefined, errors);
      } else if (
        node.type === "FunctionDeclaration" ||
        node.type === "FunctionExpression" ||
        node.type === "ArrowFunctionExpression"
      ) {
        if (hasUndefinedUnionMember(node.returnType?.typeAnnotation)) {
          errors.push(`${rel}: 戻り値型に '| undefined' は禁止です（Maybe<T> を返してください）`);
        }
      }
    });
  }
  return errors;
}
