import { walkAst } from "../shared/ast.mjs";
import { keyName, staticString } from "../shared/globals.mjs";
import { modulesDeclaring } from "../shared/scopes.mjs";
import { callsOfImport } from "../shared/uses.mjs";

const RELAY = "relayDispatch";
const DISPATCH = "dispatch";
const SHOWN = "shown";
const SHOW = "show";
const SEND = "send";
const WIRED_FORM = `<View ${SHOWN}={wire.show(state)} ${DISPATCH}={${RELAY}(${DISPATCH}, (own) => wire.send(state, own))} />`;

/** `wire.<field>(state, …)` with plain names for the wire and the state. */
function wireCall(node, field) {
  const callee = node?.type === "CallExpression" ? node.callee : undefined;
  const [state, ...rest] = node?.arguments ?? [];
  const isWireCall =
    callee?.type === "MemberExpression" &&
    !callee.computed &&
    callee.object.type === "Identifier" &&
    callee.property.name === field &&
    state?.type === "Identifier";
  return isWireCall ? { wire: callee.object.name, state: state.name, rest } : undefined;
}

function attributeValue(element, name) {
  return element.attributes.find(
    (attribute) => attribute.type === "JSXAttribute" && attribute.name.name === name,
  )?.value?.expression;
}

function isNamed(node, name) {
  return node?.type === "Identifier" && node.name === name;
}

/** `relayDispatch(dispatch, (own) => wire.send(state, own))`: the wire and state it sends through. */
function sentThrough(relay) {
  const [handed, send, ...more] = relay.arguments;
  const [own, ...others] = send?.type === "ArrowFunctionExpression" ? send.params : [];
  const sent = wireCall(send?.body, SEND);
  const isRelayOfOwn =
    isNamed(handed, DISPATCH) &&
    more.length + others.length === 0 &&
    own?.type === "Identifier" &&
    sent?.rest.length === 1 &&
    isNamed(sent.rest[0], own.name);
  return isRelayOfOwn ? sent : undefined;
}

/** The calls of the relay a module imports; one of the same name that it declares is none. */
export function relayCalls(program) {
  return callsOfImport(program, RELAY);
}

/** The relay call of an element written in the wired form, with one wire and one state. */
export function wiredRelay(element, relays) {
  const relay = attributeValue(element, DISPATCH);
  const sent = relays.has(relay) ? sentThrough(relay) : undefined;
  const shown = wireCall(attributeValue(element, SHOWN), SHOW);
  const isWired =
    element.attributes.length === 2 &&
    shown?.rest.length === 0 &&
    shown.wire === sent?.wire &&
    shown.state === sent.state;
  return isWired ? relay : undefined;
}

const WRAP_FORM = `${SEND}: (_state, own) => ({ kind: "View", msg: own })`;

function propertyNamed(object, name) {
  return object.properties.find(
    (property) => property.type === "Property" && keyName(property) === name,
  );
}

/** `{ kind: "View", msg: own }` and nothing more. */
function wrapsUnderName(wrapped, own) {
  const kind = propertyNamed(wrapped, "kind")?.value;
  return (
    wrapped.properties.length === 2 &&
    kind?.type === "Literal" &&
    staticString(kind) !== undefined &&
    isNamed(propertyNamed(wrapped, "msg")?.value, own.name)
  );
}

/** `(_state, own) => ({ kind: "View", msg: own })`: the view's message, untouched, under a name. */
function wrapsOwnMessage(send) {
  const [, own, ...others] = send?.type === "ArrowFunctionExpression" ? send.params : [];
  return (
    others.length === 0 &&
    own?.type === "Identifier" &&
    send.body.type === "ParenthesizedExpression" &&
    send.body.expression.type === "ObjectExpression" &&
    wrapsUnderName(send.body.expression, own)
  );
}

/**
 * Views laid over one model send the disjoint sum of their messages, so a wire's send only names
 * which view spoke; what the message means is update's to say.
 */
function checkWireSends(rel, program, errors) {
  walkAst(program, (node) => {
    const isWire =
      node.type === "ObjectExpression" && propertyNamed(node, SHOW) && propertyNamed(node, SEND);
    if (isWire && !wrapsOwnMessage(propertyNamed(node, SEND).value)) {
      errors.push(`${rel}: a wire's send only wraps the view's message, as ${WRAP_FORM}`);
    }
  });
}

/**
 * A view's own dispatch is made only where the view is joined to a wire, and from the same wire
 * and state as what it is shown: the message it sends is read against what was drawn.
 */
export function checkWiredViews(parsedFiles) {
  const errors = [];
  for (const { rel } of modulesDeclaring(parsedFiles, RELAY).slice(1)) {
    errors.push(
      `${rel}: ${RELAY} is declared in another module too; an import of that name would then not mean the one relay`,
    );
  }
  for (const { rel, program } of parsedFiles) {
    checkWireSends(rel, program, errors);
    const { calls, others } = relayCalls(program);
    const wired = new Set();
    walkAst(program, (node) => {
      if (node.type === "JSXOpeningElement") {
        wired.add(wiredRelay(node, calls));
      }
    });
    const unwired = [...calls].filter((call) => !wired.has(call));
    errors.push(
      ...[...unwired, ...others].map(
        () => `${rel}: ${RELAY} is called only in the form ${WIRED_FORM}`,
      ),
    );
  }
  return errors;
}
