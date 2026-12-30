import { walkAst } from "../shared/ast.mjs";
import { createExceptionFilter, loadAllow } from "../shared/config.mjs";
import {
  collectGlobalUses,
  isBareCall,
  keyName,
  staticString,
  unwrapExpr,
  UNKNOWN,
} from "../shared/globals.mjs";

const BANNED_EGRESS_GLOBALS = new Set([
  "XMLHttpRequest",
  "WebSocket",
  "WebSocketStream",
  "EventSource",
  "WebTransport",
  "RTCPeerConnection",
  "webkitRTCPeerConnection",
  "Request",
  "fetchLater",
  "importScripts",
  "open",
]);
const BANNED_EGRESS_METHODS = new Set(["sendBeacon", "requestSubmit", "submit"]);
const NAVIGATING_LOCATION_METHODS = new Set(["assign", "replace", UNKNOWN]);
const REMOTE_URL_RE = /^(?:(?:https?|wss?):)?\/\//iu;
const allowedFetchOptions = loadAllow(import.meta.url);
const reportFetchExceptions = createExceptionFilter(import.meta.url);

function describeOption(option) {
  const name = (option.type === "Property" && keyName(option)) || "(spread or computed)";
  return [name, `${name}=${staticString(option.value) ?? "(dynamic)"}`];
}

/** An allowed "name" takes any value; "name=value" is pinned: it must be written, with that value. */
function checkFetchOptions(rel, node, errors) {
  const init = unwrapExpr(node.arguments[1]);
  if (init?.type !== "ObjectExpression") {
    errors.push(`${rel}: fetch() must pass an explicit options object with credentials: "omit"`);
    return;
  }
  const options = init.properties.map(describeOption);
  for (const [name, assignment] of options) {
    if (!allowedFetchOptions.has(name) && !allowedFetchOptions.has(assignment)) {
      errors.push(
        `${rel}: fetch() option ${assignment} is forbidden (noninterference: no data egress)`,
      );
    }
  }
  const written = new Set(options.map(([, assignment]) => assignment));
  if (allowedFetchOptions.some((entry) => entry.includes("=") && !written.has(entry))) {
    errors.push(`${rel}: fetch() must write every pinned option in privacy.toml (noninterference)`);
  }
}

function describeEgress({ path, role }) {
  const [root, member] = path;
  if (role === "typeof") {
    return undefined;
  }
  if (root === undefined || root === UNKNOWN) {
    return "aliasing or dynamically indexing the global object";
  }
  if (BANNED_EGRESS_GLOBALS.has(root)) {
    return root;
  }
  const navigates =
    root === "location" &&
    (role === "assign" || member === undefined || NAVIGATING_LOCATION_METHODS.has(member));
  return navigates ? "navigating or aliasing location" : undefined;
}

function checkGlobals(rel, program, errors) {
  const fetchLocationErrors = [];
  for (const use of collectGlobalUses(program)) {
    const egress = describeEgress(use);
    if (egress) {
      errors.push(`${rel}: ${egress} is forbidden (noninterference: no data egress)`);
    }
    if (use.path[0] !== "fetch" || use.role === "typeof") {
      continue;
    }
    fetchLocationErrors.push({
      kind: "fetch",
      message: `${rel}: fetch() is forbidden outside allowed asset fetcher (noninterference)`,
    });
    if (isBareCall(use)) {
      checkFetchOptions(rel, use.node, errors);
    } else {
      errors.push(`${rel}: fetch must be called directly, not aliased or passed (noninterference)`);
    }
  }
  return fetchLocationErrors;
}

/** `https://host/?q=${secret}`: data can leave through any URL sink (img, link, import), not only fetch. */
function isDynamicRemoteUrl(node) {
  if (node.type === "TemplateLiteral") {
    return node.expressions.length > 0 && REMOTE_URL_RE.test(node.quasis[0].value.cooked ?? "");
  }
  return (
    node.type === "BinaryExpression" &&
    node.operator === "+" &&
    REMOTE_URL_RE.test(staticString(node.left) ?? "")
  );
}

function checkNode(rel, node, errors) {
  if (isDynamicRemoteUrl(node)) {
    errors.push(`${rel}: building a remote URL from data is forbidden (noninterference)`);
  }
  if (node.type === "MemberExpression" || node.type === "Property") {
    const name = keyName(node);
    if (BANNED_EGRESS_METHODS.has(name)) {
      errors.push(`${rel}: ${name}() is forbidden (noninterference: no data egress)`);
    }
  }
}

export function checkPrivacyNoninterference(parsedFiles) {
  const errors = [];
  for (const { rel, program } of parsedFiles) {
    walkAst(program, (node) => checkNode(rel, node, errors));
    reportFetchExceptions(rel, checkGlobals(rel, program, errors), errors);
  }
  return errors;
}
