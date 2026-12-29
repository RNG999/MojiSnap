import { walkAst } from "../shared/ast.mjs";
import { loadRuleConfig } from "../shared/config.mjs";

const { options } = loadRuleConfig(import.meta.url);
const STORAGE_WRAPPER_FILE = options.storage_wrapper_file;
const CHROME_MESSAGE_NS = new Set(["runtime", "tabs"]);
const SENDER_GUARDS = new Set(["isOwnExtensionSender", "isOffscreenSender"]);

function isMemberChain(node, parts) {
  let cur = node;
  for (let i = parts.length - 1; i >= 1; i -= 1) {
    if (
      cur?.type !== "MemberExpression" ||
      cur.computed ||
      cur.property?.type !== "Identifier" ||
      cur.property.name !== parts[i]
    ) {
      return false;
    }
    cur = cur.object;
  }
  return cur?.type === "Identifier" && cur.name === parts[0];
}

function isChromeSendMessage(callee) {
  if (
    callee?.type !== "MemberExpression" ||
    callee.property?.type !== "Identifier" ||
    callee.property.name !== "sendMessage"
  ) {
    return false;
  }
  const obj = callee.object;
  return (
    obj?.type === "MemberExpression" &&
    obj.object?.type === "Identifier" &&
    obj.object.name === "chrome" &&
    obj.property?.type === "Identifier" &&
    CHROME_MESSAGE_NS.has(obj.property.name)
  );
}

function hasTypeArgument(callNode) {
  const args = callNode.typeArguments ?? callNode.typeParameters;
  return Boolean(args && Array.isArray(args.params) && args.params.length > 0);
}

function callbackChecksSender(callbackNode) {
  if (!callbackNode) {
    return false;
  }
  let found = false;
  walkAst(callbackNode, (inner) => {
    if (
      inner.type === "CallExpression" &&
      inner.callee?.type === "Identifier" &&
      SENDER_GUARDS.has(inner.callee.name)
    ) {
      found = true;
    }
  });
  return found;
}

export function checkTypedChannels(parsedFiles) {
  const errors = [];
  for (const { rel, program } of parsedFiles) {
    walkAst(program, (node) => {
      if (node.type !== "CallExpression") {
        return;
      }
      if (isChromeSendMessage(node.callee) && !hasTypeArgument(node)) {
        errors.push(
          `${rel}: untyped chrome.*.sendMessage() call; specify an explicit role-projected channel type argument`,
        );
      }
      if (
        isMemberChain(node.callee, ["chrome", "runtime", "onMessage", "addListener"]) &&
        !callbackChecksSender(node.arguments?.[0])
      ) {
        errors.push(
          `${rel}: chrome.runtime.onMessage.addListener callback must verify sender with isOwnExtensionSender() or isOffscreenSender()`,
        );
      }
      if (
        rel !== STORAGE_WRAPPER_FILE &&
        isMemberChain(node.callee, ["chrome", "storage", "onChanged", "addListener"])
      ) {
        errors.push(
          `${rel}: direct chrome.storage.onChanged.addListener() is forbidden (use subscribeStorageChanges from ${STORAGE_WRAPPER_FILE})`,
        );
      }
    });
  }
  return errors;
}
