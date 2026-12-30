import { walkAst } from "../shared/ast.mjs";
import { createExceptionFilter } from "../shared/config.mjs";
import { collectGlobalUses, keyName, unwrapExpr } from "../shared/globals.mjs";

const reportStorageExceptions = createExceptionFilter(import.meta.url);
const SENDER_GUARDS = new Set(["isOwnExtensionSender", "isOffscreenSender"]);
const SEND_MESSAGE_RE = /^chrome\.(?:runtime|tabs)\.sendMessage(?:\.|$)/u;
const ON_MESSAGE_RE = /^chrome\.runtime\.onMessage(?:\.|$)/u;
const UNTYPED_REQUESTS = new Set(["TSUnknownKeyword", "TSAnyKeyword", "TSObjectKeyword"]);

/** Local names of the real guards; a same-named local function does not count. */
function importedGuards(program) {
  return new Set(
    program.body
      .filter((s) => s.type === "ImportDeclaration")
      .flatMap((s) => s.specifiers)
      .filter((s) => s.type === "ImportSpecifier" && SENDER_GUARDS.has(s.imported.name))
      .map((s) => s.local.name),
  );
}

function orOperands(node) {
  const expr = unwrapExpr(node);
  return expr?.type === "LogicalExpression" && expr.operator === "||"
    ? [...orOperands(expr.left), ...orOperands(expr.right)]
    : [expr];
}

function isFailedGuard(node, senderName, guards) {
  const call =
    node?.type === "UnaryExpression" && node.operator === "!" && unwrapExpr(node.argument);
  const arg = call?.type === "CallExpression" ? unwrapExpr(call.arguments[0]) : undefined;
  return guards.has(call?.callee?.name) && arg?.type === "Identifier" && arg.name === senderName;
}

/** The listener must open with `if (!guard(sender) || …) return …;` so nothing runs unverified. */
function rejectsForeignSenderFirst(callback, guards) {
  const fn = unwrapExpr(callback);
  const first = fn?.body?.type === "BlockStatement" ? fn.body.body[0] : undefined;
  const senderName = fn?.params?.[1]?.name;
  if (first?.type !== "IfStatement" || !senderName) {
    return false;
  }
  const exit =
    first.consequent.type === "BlockStatement" ? first.consequent.body[0] : first.consequent;
  return (
    exit?.type === "ReturnStatement" &&
    orOperands(first.test).some((operand) => isFailedGuard(operand, senderName, guards))
  );
}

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

function checkOnMessage(rel, { path, role, node }, guards, errors) {
  if (role !== "call" || path.length !== 4) {
    errors.push(`${rel}: chrome.runtime.onMessage must not be aliased or passed`);
    return;
  }
  if (path[3] !== "addListener") {
    return;
  }
  const [callback] = node.arguments;
  if (!rejectsForeignSenderFirst(callback, guards)) {
    errors.push(
      `${rel}: chrome.runtime.onMessage.addListener callback must verify sender with isOwnExtensionSender() or isOffscreenSender() and return in its first statement`,
    );
  } else if (!takesMessageAsUnknown(callback)) {
    errors.push(
      `${rel}: chrome.runtime.onMessage.addListener callback must take the message as ": unknown" and parse it (a type there is an unchecked cast)`,
    );
  }
}

function collectStorageErrors(rel, program) {
  const errors = [];
  walkAst(program, (node) => {
    if (
      (node.type === "MemberExpression" || node.type === "Property") &&
      keyName(node) === "onChanged"
    ) {
      errors.push({
        kind: "onChanged",
        message: `${rel}: direct chrome.storage.onChanged access is forbidden (use subscribeStorageChanges)`,
      });
    }
  });
  return errors;
}

export function checkTypedChannels(parsedFiles) {
  const errors = [];
  for (const { rel, program } of parsedFiles) {
    const guards = importedGuards(program);
    for (const use of collectGlobalUses(program)) {
      const api = use.path.join(".");
      if (SEND_MESSAGE_RE.test(api)) {
        checkSendMessage(rel, use, errors);
      } else if (ON_MESSAGE_RE.test(api)) {
        checkOnMessage(rel, use, guards, errors);
      }
    }
    reportStorageExceptions(rel, collectStorageErrors(rel, program), errors);
  }
  return errors;
}
