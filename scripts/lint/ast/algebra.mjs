import { walkAst } from "./parse.mjs";

const REACT_HOOK_RE =
  /^use(?:State|Effect|LayoutEffect|Ref|Memo|Callback|Reducer|Context|Transition|DeferredValue|SyncExternalStore|Id|ImperativeHandle)$/u;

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

function checkFunctionReturn(rel, node, errors) {
  const ret = node.returnType?.typeAnnotation;
  if (hasUndefinedUnionMember(ret)) {
    errors.push(`${rel}: 戻り値型に '| undefined' は禁止です（Maybe<T> を返してください）`);
  }
}

function resolveCalleeName(callee) {
  if (callee?.type === "Identifier") {
    return callee.name;
  }
  if (callee?.type === "MemberExpression" && callee.property?.type === "Identifier") {
    return callee.property.name;
  }
  return "";
}

function checkHookCall(rel, node, errors) {
  const calleeName = resolveCalleeName(node.callee);
  if (REACT_HOOK_RE.test(calleeName)) {
    errors.push(
      `${rel}: React Hook "${calleeName}" は全面禁止です（状態・副作用は TEA model/cmd に集約してください）`,
    );
  }
}

export function checkAlgebra(parsedFiles) {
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
        checkFunctionReturn(rel, node, errors);
      } else if (node.type === "CallExpression") {
        checkHookCall(rel, node, errors);
      }
    });
  }
  return errors;
}
