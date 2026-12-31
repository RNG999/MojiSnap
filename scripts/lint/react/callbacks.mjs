import { collectReferences, walkAst } from "../shared/ast.mjs";
import { HANDLER_SEGMENTS } from "../shared/files.mjs";
import { keyName } from "../shared/globals.mjs";
import { buildTypeGraph, findTypeDefinition } from "../shared/typegraph.mjs";

const CALLBACK_NAME_RE = /^on[A-Z]/u;
const DISPATCH = "dispatch";
const FUNCTION_TYPES = new Set(["TSFunctionType", "TSMethodSignature", "TSConstructorType"]);

function isHandlerLayer(rel) {
  return rel.split("/").some((part) => HANDLER_SEGMENTS.has(part));
}

function sendsOneMessage(node) {
  const body = node?.type === "ArrowFunctionExpression" ? node.body : undefined;
  return (
    body?.type === "CallExpression" &&
    body.callee.type === "Identifier" &&
    body.callee.name === DISPATCH &&
    body.arguments.length === 1 &&
    body.arguments[0].type !== "SpreadElement"
  );
}

function bindsDispatchOutsideParams(node) {
  if (node.type === "FunctionDeclaration" || node.type === "ClassDeclaration") {
    return node.id?.name === DISPATCH;
  }
  const target = node.type === "VariableDeclarator" ? node.id : node.left;
  const isBinding = node.type === "VariableDeclarator" || node.type === "AssignmentExpression";
  return isBinding && collectReferences(target).some(({ name }) => name === DISPATCH);
}

/**
 * A callback is a capability the view is handed, so the only one it may be handed is dispatch,
 * and dispatch is only what the file itself was handed: a parameter, never a local binding.
 */
function checkGivenCallbacks(rel, program, errors) {
  walkAst(program, (node) => {
    if (node.type === "JSXSpreadAttribute") {
      errors.push(`${rel}: spread props are forbidden here (they could carry any callback)`);
    }
    if (bindsDispatchOutsideParams(node)) {
      errors.push(
        `${rel}: ${DISPATCH} must stay the parameter it arrived as (take it in the parameter list)`,
      );
    }
    const [name, value] =
      node.type === "JSXAttribute"
        ? [node.name.name, node.value?.expression]
        : [node.type === "Property" ? keyName(node) : undefined, node.value];
    if (CALLBACK_NAME_RE.test(name ?? "") && !sendsOneMessage(value)) {
      errors.push(
        `${rel}: ${name} must be written as (…) => ${DISPATCH}(message); a view may only send messages`,
      );
    }
  });
}

function holdsFunction(ctx, rel, node) {
  let found = false;
  walkAst(node, (inner) => {
    if (FUNCTION_TYPES.has(inner.type)) {
      found = true;
    }
    const name = inner.type === "TSTypeReference" ? inner.typeName.name : undefined;
    const definition = name === undefined ? undefined : findTypeDefinition(ctx.graph, rel, name);
    const key = `${definition?.fileRel}::${name}`;
    if (definition && !ctx.visited.has(key)) {
      ctx.visited.add(key);
      found ||= holdsFunction(ctx, definition.fileRel, definition.node);
    }
  });
  return found;
}

/** Callbacks are named on*, so the rule above sees every one a view takes. */
function checkTakenCallbacks(graph, rel, program, errors) {
  walkAst(program, (node) => {
    if (node.type !== "TSPropertySignature" && node.type !== "TSMethodSignature") {
      return;
    }
    const name = keyName(node) ?? "(computed)";
    const typeNode = node.type === "TSMethodSignature" ? node : node.typeAnnotation;
    if (
      !CALLBACK_NAME_RE.test(name) &&
      holdsFunction({ graph, visited: new Set() }, rel, typeNode)
    ) {
      errors.push(
        `${rel}: "${name}" holds a function; name a view's callbacks on* so that what it is given can be checked`,
      );
    }
  });
}

export function checkViewCallbacks(parsedFiles) {
  const errors = [];
  const graph = buildTypeGraph(parsedFiles);
  for (const { rel, program } of parsedFiles) {
    if (!rel.endsWith(".tsx")) {
      continue;
    }
    if (isHandlerLayer(rel)) {
      checkGivenCallbacks(rel, program, errors);
    } else {
      checkTakenCallbacks(graph, rel, program, errors);
    }
  }
  return errors;
}
