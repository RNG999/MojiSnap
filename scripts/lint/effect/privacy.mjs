import { walkAst } from "../shared/ast.mjs";
import { createExceptionFilter } from "../shared/config.mjs";
import {
  collectGlobalUses,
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
const ALLOWED_FETCH_OPTIONS = new Set([
  "cache",
  "credentials",
  "integrity",
  "method",
  "mode",
  "redirect",
  "referrerPolicy",
  "signal",
]);
const REMOTE_URL_RE = /^(?:(?:https?|wss?):)?\/\//iu;
const reportFetchExceptions = createExceptionFilter(import.meta.url);

function checkFetchOption(rel, option, errors) {
  const name = option.type === "Property" ? keyName(option) : undefined;
  if (name === "body") {
    errors.push(
      `${rel}: fetch() with a request body is forbidden (noninterference: no data egress)`,
    );
  } else if (!ALLOWED_FETCH_OPTIONS.has(name)) {
    errors.push(
      `${rel}: fetch() option "${name ?? "(spread or computed)"}" is forbidden (noninterference: no data egress)`,
    );
  }
  if (name === "method" && staticString(option.value)?.toUpperCase() !== "GET") {
    errors.push(`${rel}: fetch() must be GET-only (noninterference: no data egress)`);
  }
}

function checkFetchOptions(rel, node, errors) {
  const init = unwrapExpr(node.arguments[1]);
  if (init?.type !== "ObjectExpression") {
    errors.push(`${rel}: fetch() must pass an explicit options object with credentials: "omit"`);
    return;
  }
  for (const option of init.properties) {
    checkFetchOption(rel, option, errors);
  }
  const credentials = init.properties.filter(
    (p) => p.type === "Property" && keyName(p) === "credentials",
  );
  if (credentials.length !== 1 || staticString(credentials[0].value) !== "omit") {
    errors.push(`${rel}: fetch() must specify credentials: "omit" (noninterference)`);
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
    fetchLocationErrors.push(
      `${rel}: fetch() is forbidden outside allowed asset fetcher (noninterference)`,
    );
    if (use.role === "call" && use.path.length === 1) {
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
