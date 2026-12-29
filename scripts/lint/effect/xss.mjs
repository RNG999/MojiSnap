import { walkAst } from "../shared/ast.mjs";

const FORBIDDEN_HTML_PROPS = new Set(["innerHTML", "outerHTML", "insertAdjacentHTML"]);
const FORBIDDEN_DOC_METHODS = new Set(["write", "writeln"]);

function checkMemberSink(rel, node, errors) {
  if (node.computed || node.property?.type !== "Identifier") {
    return;
  }
  const prop = node.property.name;
  if (FORBIDDEN_HTML_PROPS.has(prop)) {
    errors.push(`${rel}: raw HTML sink ".${prop}" is forbidden (XSS risk)`);
  }
  if (
    node.object?.type === "Identifier" &&
    node.object.name === "document" &&
    FORBIDDEN_DOC_METHODS.has(prop)
  ) {
    errors.push(`${rel}: document.${prop}() is forbidden (XSS risk)`);
  }
}

/**
 * XSS / 生 HTML 注入 API（innerHTML / outerHTML / insertAdjacentHTML /
 * dangerouslySetInnerHTML / document.write）を src/ 全体で静的禁止する。
 */
export function checkNoRawHtmlInjection(parsedFiles) {
  const errors = [];
  for (const { rel, program } of parsedFiles) {
    walkAst(program, (node) => {
      if (node.type === "MemberExpression") {
        checkMemberSink(rel, node, errors);
      } else if (
        node.type === "JSXAttribute" &&
        node.name?.type === "JSXIdentifier" &&
        node.name.name === "dangerouslySetInnerHTML"
      ) {
        errors.push(`${rel}: dangerouslySetInnerHTML is forbidden (XSS risk)`);
      }
    });
  }
  return errors;
}
