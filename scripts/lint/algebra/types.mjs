import { walkAst } from "../shared/ast.mjs";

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

function checkUnionType(rel, node, isModel, errors) {
  if (node.types.some((t) => t.type === "TSNullKeyword")) {
    errors.push(`${rel}: null 型ユニオンは禁止です（Maybe<T> を使用してください）`);
  }
  if (
    isModel &&
    rel !== "src/shared/model/maybe.ts" &&
    node.types.some((t) => t.type === "TSUndefinedKeyword")
  ) {
    errors.push(`${rel}: model/ 内で '| undefined' は禁止です（Maybe<T> を使用してください）`);
  }
}

export function checkAlgebraTypes(parsedFiles) {
  const errors = [];
  for (const { rel, program } of parsedFiles) {
    const isModel = /\/model\//u.test(rel);
    walkAst(program, (node) => {
      if (node.type === "SwitchStatement") {
        errors.push(`${rel}: switch 文は禁止です（matchKind / matchBy を使用してください）`);
      } else if (isModel && node.type === "ThrowStatement") {
        errors.push(`${rel}: model/ 内で throw は禁止です（Result<T, E> を返してください）`);
      } else if (node.type === "TSUnionType") {
        checkUnionType(rel, node, isModel, errors);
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
