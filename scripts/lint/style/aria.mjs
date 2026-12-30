import { walkAst } from "../shared/ast.mjs";
import { loadAllow } from "../shared/config.mjs";

/** Methods an onClick may call, alone, without making its element interactive. */
const passiveHandlers = loadAllow(import.meta.url);

const INTERACTIVE_TAGS = new Set(["button", "a", "input", "select", "textarea"]);

function getJsxTagName(nameNode) {
  return nameNode?.type === "JSXIdentifier" ? nameNode.name : undefined;
}

function getAttr(opening, attrName) {
  return opening.attributes?.find(
    (attr) =>
      attr.type === "JSXAttribute" &&
      attr.name?.type === "JSXIdentifier" &&
      attr.name.name === attrName,
  );
}

function extractSingleCall(body) {
  if (body?.type === "CallExpression") {
    return body;
  }
  if (body?.type === "BlockStatement" && body.body.length === 1) {
    const stmt = body.body[0];
    if (stmt?.type === "ExpressionStatement" && stmt.expression?.type === "CallExpression") {
      return stmt.expression;
    }
  }
  return undefined;
}

function isPassiveHandler(onClickAttr) {
  const expr = onClickAttr?.value?.expression;
  if (!expr || (expr.type !== "ArrowFunctionExpression" && expr.type !== "FunctionExpression")) {
    return false;
  }
  const call = extractSingleCall(expr.body);
  return (
    call?.callee?.type === "MemberExpression" &&
    call.callee.property?.type === "Identifier" &&
    passiveHandlers.has(call.callee.property.name)
  );
}

function hasAriaLabel(opening) {
  return Boolean(getAttr(opening, "aria-label") || getAttr(opening, "aria-labelledby"));
}

export function checkAriaAttributes(parsedFiles) {
  const errors = [];
  for (const { rel, program } of parsedFiles) {
    if (!rel.endsWith(".tsx")) {
      continue;
    }
    walkAst(program, (node) => {
      if (node.type !== "JSXOpeningElement") {
        return;
      }
      const tag = getJsxTagName(node.name);
      if (!tag) {
        return;
      }
      const onClick = getAttr(node, "onClick");
      const isInteractive =
        INTERACTIVE_TAGS.has(tag) || (Boolean(onClick) && !isPassiveHandler(onClick));
      if (isInteractive && !hasAriaLabel(node)) {
        errors.push(
          `${rel}: interactive <${tag}> must specify aria-label or aria-labelledby (for accessibility & RUM)`,
        );
      }
    });
  }
  return errors;
}
