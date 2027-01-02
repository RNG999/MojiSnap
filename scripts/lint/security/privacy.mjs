import { walkAst } from "../shared/ast.mjs";
import { createExceptionFilter, loadAllow } from "../shared/config.mjs";
import { UNKNOWN, isBareCall, keyName, staticString, unwrapExpr } from "../shared/globals.mjs";
import { collectBindingUses, collectGlobalUses } from "../shared/uses.mjs";
import { declaresAtTop } from "../shared/scopes.mjs";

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
      errors.push(`${rel}: fetch() option ${assignment} is forbidden (no data egress)`);
    }
  }
  const written = new Set(options.map(([, assignment]) => assignment));
  if (allowedFetchOptions.some((entry) => entry.includes("=") && !written.has(entry))) {
    errors.push(`${rel}: fetch() must write every pinned option in privacy.toml (no data egress)`);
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

/** The one function that narrows a fetch to the asset hosts before anything else can hold it. */
const NARROWING_CALL = "createOcrHost";

/** A call of the imported function itself: a local one of the same name narrows nothing. */
function narrowedRanges(program) {
  return collectBindingUses(program)
    .filter(
      ({ binding, path, role }) =>
        role === "call" &&
        path.length === 1 &&
        binding.kind === "import" &&
        binding.imported === NARROWING_CALL,
    )
    .flatMap(({ node }) => node.arguments.map((argument) => [argument.start, argument.end]));
}

function checkGlobals(rel, program, errors) {
  const fetchLocationErrors = [];
  const narrowed = narrowedRanges(program);
  for (const use of collectGlobalUses(program)) {
    const egress = describeEgress(use);
    if (egress) {
      errors.push(`${rel}: ${egress} is forbidden (no data egress)`);
    }
    if (use.path[0] !== "fetch" || use.role === "typeof") {
      continue;
    }
    fetchLocationErrors.push({
      kind: "fetch",
      message: `${rel}: fetch() is forbidden outside allowed asset fetcher (no data egress)`,
    });
    if (!narrowed.some(([start, end]) => start <= use.node.start && use.node.end <= end)) {
      errors.push(
        `${rel}: fetch() must be written inside the arguments of ${NARROWING_CALL}(), which narrows it to the asset hosts (no data egress)`,
      );
    }
    if (isBareCall(use)) {
      checkFetchOptions(rel, use.node, errors);
    } else {
      errors.push(`${rel}: fetch must be called directly, not aliased or passed (no data egress)`);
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
    errors.push(`${rel}: building a remote URL from data is forbidden (no data egress)`);
  }
  if (node.type === "MemberExpression" || node.type === "Property") {
    const name = keyName(node);
    if (BANNED_EGRESS_METHODS.has(name)) {
      errors.push(`${rel}: ${name}() is forbidden (no data egress)`);
    }
  }
}

/** An import of the name then means that one function, through whatever module re-exports it. */
function checkOneNarrowingCall(parsedFiles, errors) {
  const [, ...others] = parsedFiles.filter(({ program }) => declaresAtTop(program, NARROWING_CALL));
  for (const { rel } of others) {
    errors.push(
      `${rel}: ${NARROWING_CALL} is declared in another module too; a fetch could then be written inside a call of this one (no data egress)`,
    );
  }
}

export function checkNoDataEgress(parsedFiles) {
  const errors = [];
  checkOneNarrowingCall(parsedFiles, errors);
  for (const { rel, program } of parsedFiles) {
    walkAst(program, (node) => checkNode(rel, node, errors));
    reportFetchExceptions(rel, checkGlobals(rel, program, errors), errors);
  }
  return errors;
}
