import { unwrapExpr } from "../shared/globals.mjs";
import { collectGlobalUses } from "../shared/uses.mjs";

const SEND_MESSAGE_RE = /^chrome\.(?:runtime|tabs)\.sendMessage(?:\.|$)/u;
const ON_MESSAGE_RE = /^chrome\.runtime\.onMessage(?:\.|$)/u;
const UNTYPED_REQUESTS = new Set(["TSUnknownKeyword", "TSAnyKeyword", "TSObjectKeyword"]);

function checkSendMessage(rel, { path, role, node }, errors) {
  if (role !== "call" || path.length !== 3) {
    errors.push(`${rel}: chrome.*.sendMessage must be called directly, not aliased or passed`);
    return;
  }
  const types = node.typeArguments?.params ?? [];
  if (types.length !== 2 || UNTYPED_REQUESTS.has(types[0].type)) {
    errors.push(
      `${rel}: untyped chrome.*.sendMessage() call; specify explicit role-projected <Request, Response> type arguments`,
    );
  }
  if (path[1] === "runtime" && node.arguments.length !== 1) {
    errors.push(`${rel}: chrome.runtime.sendMessage() must not target another extension`);
  }
}

/** A type on the message parameter is a cast: nothing has checked what actually arrived. */
function takesMessageAsUnknown(callback) {
  const message = unwrapExpr(callback)?.params?.[0];
  return message?.typeAnnotation?.typeAnnotation?.type === "TSUnknownKeyword";
}

function checkOnMessage(rel, { path, role, node }, errors) {
  if (role !== "call" || path.length !== 4) {
    errors.push(`${rel}: chrome.runtime.onMessage must not be aliased or passed`);
    return;
  }
  if (path[3] !== "addListener") {
    return;
  }
  const [callback] = node.arguments;
  if (!takesMessageAsUnknown(callback)) {
    errors.push(
      `${rel}: chrome.runtime.onMessage.addListener callback must take the message as ": unknown" and parse it (a type there is an unchecked cast)`,
    );
  }
}

export function checkTypedChannels(parsedFiles) {
  const errors = [];
  for (const { rel, program } of parsedFiles) {
    for (const use of collectGlobalUses(program)) {
      const api = use.path.join(".");
      if (SEND_MESSAGE_RE.test(api)) {
        checkSendMessage(rel, use, errors);
      } else if (ON_MESSAGE_RE.test(api)) {
        checkOnMessage(rel, use, errors);
      }
    }
  }
  return errors;
}
