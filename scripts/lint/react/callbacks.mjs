import { collectReferences, FUNCTION_NODES, walkAst } from "../shared/ast.mjs";
import { loadAllow } from "../shared/config.mjs";
import { HANDLER_SEGMENTS } from "../shared/files.mjs";
import { keyName } from "../shared/globals.mjs";
import { buildTypeGraph, findTypeDefinition } from "../shared/typegraph.mjs";

const CALLBACK_NAME_RE = /^on[A-Z]/u;
const callbackDirs = loadAllow(import.meta.url);
const DISPATCH = "dispatch";
const DISPATCH_TYPE = "Dispatch";
const RELAY = "relayDispatch";
const SPREADS = new Set(["JSXSpreadAttribute", "SpreadElement", "RestElement"]);
const TYPE_DECLARATIONS = new Set([
  "TSInterfaceDeclaration",
  "TSTypeAliasDeclaration",
  "TSTypeAnnotation",
]);
const FUNCTION_TYPES = new Set(["TSFunctionType", "TSMethodSignature", "TSConstructorType"]);

function isHandlerLayer(rel) {
  return rel.split("/").some((part) => HANDLER_SEGMENTS.has(part));
}

/** The message itself, or a function that only builds it and so captures nothing that can act. */
function buildsOneMessage(node) {
  let built = node?.type === "ArrowFunctionExpression" ? node.body : node;
  while (built?.type === "ParenthesizedExpression") {
    built = built.expression;
  }
  const namesDispatch = collectReferences(built).some(({ name }) => name === DISPATCH);
  return built?.type === "ObjectExpression" && !namesDispatch;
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
 * A callback is a capability, so an entry point hands a view none: only messages, and the one
 * dispatch it was itself handed as a parameter.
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
    if (CALLBACK_NAME_RE.test(name ?? "") && !buildsOneMessage(value)) {
      errors.push(
        `${rel}: ${name} must be a message or (…) => message; the view sends it with the ${DISPATCH} it is handed`,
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

function isDispatchType(type) {
  return type?.type === "TSTypeReference" && type.typeName.name === DISPATCH_TYPE;
}

/** A type predicate can claim any value is a Dispatch, which the type checker then believes. */
function checkNoForgedDispatch(rel, program, errors) {
  walkAst(program, (node) => {
    if (node.type !== "TSTypePredicate") {
      return;
    }
    walkAst(node.typeAnnotation, (inner) => {
      if (inner.type === "TSTypeReference" && inner.typeName.name === DISPATCH_TYPE) {
        errors.push(
          `${rel}: a type predicate must not name ${DISPATCH_TYPE} (only startProgram makes one)`,
        );
      }
    });
  });
}

/**
 * Only the parts every view is built from take callbacks; a view above them is handed dispatch
 * and sends messages of its own.
 */
function takenFunctionError(rel, name) {
  if (!callbackDirs.some((dir) => rel.startsWith(dir))) {
    return `${rel}: "${name}" holds a function; a view takes ${DISPATCH} and sends its own messages (react/callbacks.toml lists where callbacks are taken)`;
  }
  return CALLBACK_NAME_RE.test(name)
    ? undefined
    : `${rel}: "${name}" holds a function; name a view's callbacks on* so that what it is given can be checked`;
}

/** Callbacks are named on*, so the rule above sees every one a view takes. */
function checkTakenCallbacks(graph, rel, program, errors) {
  walkAst(program, (node) => {
    if (node.type !== "TSPropertySignature" && node.type !== "TSMethodSignature") {
      return;
    }
    const name = keyName(node) ?? "(computed)";
    const typeNode = node.type === "TSMethodSignature" ? node : node.typeAnnotation;
    const namesDispatchType = isDispatchType(node.typeAnnotation?.typeAnnotation);
    if (namesDispatchType !== (name === DISPATCH)) {
      errors.push(
        `${rel}: a ${DISPATCH_TYPE} is taken as "${DISPATCH}", and nothing else has that name`,
      );
    } else if (!namesDispatchType && holdsFunction({ graph, visited: new Set() }, rel, typeNode)) {
      const message = takenFunctionError(rel, name);
      if (message !== undefined) {
        errors.push(message);
      }
    }
  });
}

function isCallee(parent, key) {
  return parent?.type === "CallExpression" && key === "callee";
}

/** `dispatch` written where it is taken apart, renamed, or reached through an object. */
function dispatchByAnotherName(node) {
  if (node.type === "MemberExpression" && keyName(node) === DISPATCH) {
    return `.${DISPATCH}`;
  }
  const isRenamed = node.type === "Property" && keyName(node) === DISPATCH && !node.shorthand;
  return isRenamed ? `${DISPATCH}:` : undefined;
}

/** The name of what a view was handed, when this identifier uses it: dispatch, or a called on*. */
function handedName(node, { parent, key, attribute }) {
  if (node.type !== "Identifier") {
    return undefined;
  }
  if (node.name === DISPATCH) {
    const isHandedOn = attribute === DISPATCH || (parent?.type === "Property" && parent.shorthand);
    return isCallee(parent, key) || !isHandedOn ? DISPATCH : undefined;
  }
  return isCallee(parent, key) && CALLBACK_NAME_RE.test(node.name) ? node.name : undefined;
}

function rootName(node) {
  return node.type === "MemberExpression" ? rootName(node.object) : node.name;
}

/** Imports and top-level declarations: what the module holds itself, never what a caller passed. */
function moduleLevelNames(program) {
  return new Set(
    program.body.flatMap((statement) => {
      const declared = statement.declaration ?? statement;
      const targets = [
        ...(declared.specifiers ?? []).map((specifier) => specifier.local),
        ...(declared.declarations ?? []).map((declarator) => declarator.id),
        declared.id,
      ];
      return targets.flatMap((target) => (target?.type === "Identifier" ? [target.name] : []));
    }),
  );
}

/** Ways to get at a callback without writing its name, which the checks below go by. */
function wholeObjectReach(node, parent, key, moduleNames) {
  if (SPREADS.has(node.type)) {
    return "spread and rest";
  }
  if (node.type === "MemberExpression" && keyName(node) === undefined) {
    return moduleNames.has(rootName(node)) ? undefined : "a computed key on what was passed in";
  }
  const isRead = !(parent?.type === "MemberExpression" && key === "property" && !parent.computed);
  return node.type === "Identifier" && node.name === "Object" && isRead
    ? "enumerating with Object"
    : undefined;
}

/** The attribute an expression is the whole value of: `x` in `onClick={x}`, but not in `{f(x)}`. */
function attributeOf(node, { parent, attribute }) {
  if (node.type === "JSXAttribute") {
    return node.name.name;
  }
  return parent?.type === "JSXAttribute" && node.type === "JSXExpressionContainer"
    ? attribute
    : undefined;
}

/**
 * A view runs when it is drawn, so what it was handed may act only while an event is handled:
 * dispatch and on* are called inside the function written as an element's on* attribute, and
 * dispatch goes nowhere else but down, as dispatch={dispatch}.
 */
function importsRelay(program) {
  return program.body.some(
    (statement) =>
      statement.type === "ImportDeclaration" &&
      statement.specifiers.some(
        (specifier) => specifier.imported?.name === RELAY && specifier.local.name === RELAY,
      ),
  );
}

function isRelayCall(node) {
  return (
    node?.type === "CallExpression" &&
    node.callee.type === "Identifier" &&
    node.callee.name === RELAY
  );
}

/** The dispatch in dispatch={relayDispatch(dispatch, …)}: handed down under the view's own messages. */
function relayedDispatch(node) {
  const isHandedOn = node.type === "JSXAttribute" && node.name.name === DISPATCH;
  const call = isHandedOn ? node.value?.expression : undefined;
  const [first] = isRelayCall(call) ? call.arguments : [];
  return first?.type === "Identifier" && first.name === DISPATCH ? first : undefined;
}

function isSkipped(node, relayed) {
  return typeof node?.type !== "string" || TYPE_DECLARATIONS.has(node.type) || relayed.has(node);
}

function checkCalledInHandlers(rel, program, errors) {
  const moduleNames = moduleLevelNames(program);
  const relayed = new Set();
  if (importsRelay(program)) {
    walkAst(program, (node) => relayed.add(relayedDispatch(node)));
  }
  const visit = (node, at) => {
    if (isSkipped(node, relayed)) {
      return;
    }
    const reach = wholeObjectReach(node, at.parent, at.key, moduleNames);
    if (reach !== undefined) {
      errors.push(`${rel}: ${reach} is forbidden in a view (it reaches props without naming them)`);
    }
    const used = dispatchByAnotherName(node) ?? handedName(node, at);
    if (used !== undefined && !(isCallee(at.parent, at.key) && at.inHandler)) {
      errors.push(
        `${rel}: ${used} is used outside an event handler; call it only inside the function written as an on* attribute`,
      );
    }
    const isHandler = FUNCTION_NODES.has(node.type) && CALLBACK_NAME_RE.test(at.attribute ?? "");
    const inside = { inHandler: at.inHandler || isHandler, attribute: attributeOf(node, at) };
    for (const [key, value] of Object.entries(node)) {
      for (const child of Array.isArray(value) ? value : [value]) {
        visit(child, { ...inside, parent: node, key });
      }
    }
  };
  visit(program, { inHandler: false });
}

export function checkViewCallbacks(parsedFiles) {
  const errors = [];
  const graph = buildTypeGraph(parsedFiles);
  for (const { rel, program } of parsedFiles) {
    checkNoForgedDispatch(rel, program, errors);
    if (!rel.endsWith(".tsx")) {
      continue;
    }
    if (isHandlerLayer(rel)) {
      checkGivenCallbacks(rel, program, errors);
    } else {
      checkTakenCallbacks(graph, rel, program, errors);
      checkCalledInHandlers(rel, program, errors);
    }
  }
  return errors;
}
