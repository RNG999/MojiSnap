import { walkAst } from "../shared/ast.mjs";

export const RELAY = "relayDispatch";
const DISPATCH = "dispatch";
const SHOWN = "shown";
const SHOW = "show";
const SEND = "send";
const WIRED_FORM = `<View ${SHOWN}={wire.show(state)} ${DISPATCH}={${RELAY}(${DISPATCH}, (own) => wire.send(state, own))} />`;

function isRelayCall(node) {
  return (
    node?.type === "CallExpression" &&
    node.callee.type === "Identifier" &&
    node.callee.name === RELAY
  );
}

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

/** The relay call of an element written in the wired form, with one wire and one state. */
export function wiredRelay(element) {
  const relay = attributeValue(element, DISPATCH);
  const sent = isRelayCall(relay) ? sentThrough(relay) : undefined;
  const shown = wireCall(attributeValue(element, SHOWN), SHOW);
  const isWired =
    element.attributes.length === 2 &&
    shown?.rest.length === 0 &&
    shown.wire === sent?.wire &&
    shown.state === sent.state;
  return isWired ? relay : undefined;
}

/**
 * A view's own dispatch is made only where the view is joined to a wire, and from the same wire
 * and state as what it is shown: the message it sends is read against what was drawn.
 */
export function checkWiredViews(parsedFiles) {
  const errors = [];
  for (const { rel, program } of parsedFiles) {
    const wired = new Set();
    walkAst(program, (node) => {
      if (node.type === "JSXOpeningElement") {
        wired.add(wiredRelay(node));
      }
    });
    walkAst(program, (node) => {
      if (isRelayCall(node) && !wired.has(node)) {
        errors.push(`${rel}: ${RELAY} is called only in the form ${WIRED_FORM}`);
      }
    });
  }
  return errors;
}
