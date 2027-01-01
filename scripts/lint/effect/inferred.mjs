import { collectReferences, walkAst } from "../shared/ast.mjs";
import { loadAllow } from "../shared/config.mjs";
import { effectParams, genericOf } from "./signature.mjs";

const CALLS = new Set(["CallExpression", "NewExpression"]);

const carriers = loadAllow(import.meta.url);
const NO_INFER = "NoInfer";

function namesOutsideCarriers(typeNode, names) {
  if (!typeNode || typeof typeNode !== "object") {
    return false;
  }
  if (Array.isArray(typeNode)) {
    return typeNode.some((item) => namesOutsideCarriers(item, names));
  }
  if (typeNode.type === "TSTypeOperator" && typeNode.operator === "keyof") {
    return false;
  }
  if (typeNode.type === "TSTypeReference" && typeNode.typeName?.name === NO_INFER) {
    return false;
  }
  if (typeNode.type === "TSTypeReference" && typeNode.typeName?.type === "Identifier") {
    if (carriers.has(typeNode.typeName.name)) {
      return false;
    }
    if (names.has(typeNode.typeName.name)) {
      return true;
    }
  }
  return Object.values(typeNode).some((child) => namesOutsideCarriers(child, names));
}

/**
 * Functions that can be handed an operation as a plain value: one of their value parameters names
 * an operation type parameter outside a carrier, so inference would take the type from the value.
 * `keyof` of one names its kinds alone, which no value can be an operation by; and TypeScript
 * takes no candidate for inference from inside `NoInfer<…>` (release notes of 5.4).
 */
function introducers(parsedFiles) {
  const found = new Map();
  for (const { program } of parsedFiles) {
    walkAst(program, (node) => {
      const [name, generic] = genericOf(node);
      const names = new Set([...effectParams(generic)].map((param) => param.name?.name));
      if (name !== undefined && namesOutsideCarriers(generic?.params, names)) {
        found.set(name, [...(found.get(name) ?? []), node.id]);
      }
    });
  }
  return found;
}

function calleeName({ callee }) {
  if (callee?.type === "MemberExpression" && !callee.computed) {
    return callee.property?.name;
  }
  return callee?.type === "Identifier" ? callee.name : undefined;
}

/**
 * An operation type that is only inferred is never judged by effect/signature. So a function that
 * can take its operation from a plain value is called with its type arguments written out, and is
 * not passed around under another name.
 */
export function checkInferredOperations(parsedFiles) {
  const errors = [];
  const names = introducers(parsedFiles);
  for (const { rel, program } of parsedFiles) {
    const calledOrDeclared = new Set([...names.values()].flat());
    walkAst(program, (node) => {
      if (!CALLS.has(node.type) || !names.has(calleeName(node))) {
        return;
      }
      calledOrDeclared.add(node.callee);
      if (!node.typeArguments) {
        errors.push(
          `${rel}: ${calleeName(node)}(…) takes its operation types by inference; write them out (${calleeName(node)}<Signature, …>) so that effect/signature judges them`,
        );
      }
    });
    for (const reference of collectReferences(program)) {
      if (names.has(reference.name) && !calledOrDeclared.has(reference)) {
        errors.push(
          `${rel}: "${reference.name}" is passed around instead of being called; under another name its operation types would be inferred unseen`,
        );
      }
    }
  }
  return [...new Set(errors)];
}
