import { walkAst } from "../shared/ast.mjs";
import { collectGlobalUses, keyName, staticString, unwrapExpr } from "../shared/globals.mjs";
import { loadAllow } from "../shared/config.mjs";

const HTML_SINKS = new Set([
  "innerHTML",
  "outerHTML",
  "insertAdjacentHTML",
  "setHTMLUnsafe",
  "parseHTMLUnsafe",
  "createContextualFragment",
  "parseFromString",
  "srcdoc",
  "srcDoc",
  "dangerouslySetInnerHTML",
]);
const FORBIDDEN_DOC_METHODS = new Set(["write", "writeln"]);
const allowedExecCommands = loadAllow(import.meta.url);

/** The sink named by a node, whether as a property, object key, JSX attribute or plain string. */
function sinkName(node) {
  switch (node.type) {
    case "MemberExpression":
    case "Property":
      return node.computed ? undefined : keyName(node);
    case "JSXAttribute":
      return node.name.name;
    case "Literal":
    case "TemplateLiteral":
      return staticString(node);
    default:
      return undefined;
  }
}

function isDocumentWrite(node) {
  const owner = node.type === "MemberExpression" ? unwrapExpr(node.object) : undefined;
  return (
    owner?.type === "MemberExpression" &&
    keyName(owner) === "ownerDocument" &&
    FORBIDDEN_DOC_METHODS.has(keyName(node))
  );
}

/** Where each method takes the attribute name: setAttributeNS(namespace, name, value). */
const ATTRIBUTE_NAME_INDEX = new Map([
  ["setAttribute", 0],
  ["setAttributeNS", 1],
]);

function checkCall(rel, node, errors) {
  const callee = unwrapExpr(node.callee);
  const method = callee?.type === "MemberExpression" ? keyName(callee) : undefined;
  const arg = staticString(node.arguments[0]);
  if (method === "execCommand" && !allowedExecCommands.has(arg)) {
    errors.push(`${rel}: execCommand(${JSON.stringify(arg)}) is forbidden (XSS risk)`);
  }
  const nameIndex = ATTRIBUTE_NAME_INDEX.get(method);
  if (nameIndex !== undefined) {
    const name = staticString(node.arguments[nameIndex]);
    if (name === undefined || /^on/iu.test(name)) {
      errors.push(`${rel}: ${method}() needs a static, non-event attribute name (XSS risk)`);
    }
  }
}

/**
 * XSS / 生 HTML 注入 API（HTML_SINKS / document.write / execCommand）を src/ 全体で静的禁止する。
 * シンク名は文字列としても禁止し、el["innerHTML"] や Reflect.set、スプレッド経由の props も塞ぐ。
 */
export function checkNoRawHtmlInjection(parsedFiles) {
  const errors = [];
  for (const { rel, program } of parsedFiles) {
    walkAst(program, (node) => {
      const sink = sinkName(node);
      if (HTML_SINKS.has(sink)) {
        errors.push(`${rel}: raw HTML sink ".${sink}" is forbidden (XSS risk)`);
      }
      if (isDocumentWrite(node)) {
        errors.push(`${rel}: document.${keyName(node)}() is forbidden (XSS risk)`);
      }
      if (node.type === "CallExpression") {
        checkCall(rel, node, errors);
      }
    });
    for (const { path } of collectGlobalUses(program)) {
      if (path[0] === "document" && FORBIDDEN_DOC_METHODS.has(path[1])) {
        errors.push(`${rel}: document.${path[1]}() is forbidden (XSS risk)`);
      }
    }
  }
  return errors;
}
