import { walkAst } from "../shared/ast.mjs";

const CHROME_MESSAGE_NS = new Set(["runtime", "tabs"]);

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

export function checkTypedChannels(parsedFiles) {
  const errors = [];
  for (const { rel, program } of parsedFiles) {
    walkAst(program, (node) => {
      if (
        node.type === "CallExpression" &&
        isChromeSendMessage(node.callee) &&
        !hasTypeArgument(node)
      ) {
        errors.push(
          `${rel}: untyped chrome.*.sendMessage() call; specify an explicit role-projected channel type argument`,
        );
      }
    });
  }
  return errors;
}
