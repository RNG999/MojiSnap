import { walkAst } from "../shared/ast.mjs";

const FORBIDDEN_LOGICAL_OPS = new Set(["&&", "||", "??"]);

function unwrapParens(node) {
  let cur = node;
  while (cur?.type === "ParenthesizedExpression") {
    cur = cur.expression;
  }
  return cur;
}

function isJsxNode(node) {
  const inner = unwrapParens(node);
  return inner?.type === "JSXElement" || inner?.type === "JSXFragment";
}

function isEmptyBranch(node, otherIsJsx) {
  const inner = unwrapParens(node);
  if (!inner) {
    return false;
  }
  if (inner.type === "Identifier" && inner.name === "undefined") {
    return true;
  }
  if (inner.type === "JSXFragment") {
    return inner.children.every((child) => child.type === "JSXText" && child.value.trim() === "");
  }
  if (inner.type === "UnaryExpression" && inner.operator === "void") {
    return true;
  }
  if (inner.type === "Literal") {
    return inner.value === null || inner.value === false || (otherIsJsx && inner.value === "");
  }
  return false;
}

/** JSX that shows something: `<></>` is an empty branch, not content. */
function isRenderedJsx(node) {
  return isJsxNode(node) && !isEmptyBranch(node, false);
}

function checkConditionalInJsx(rel, expr, errors, reportedCondNodes) {
  const cons = unwrapParens(expr.consequent);
  const alt = unwrapParens(expr.alternate);
  if (cons?.type === "ConditionalExpression" || alt?.type === "ConditionalExpression") {
    reportedCondNodes.add(expr);
    errors.push(
      `${rel}: nested ternary in JSX is forbidden (model exclusive states as a discriminated sum type and use matchKind)`,
    );
  } else if (isEmptyBranch(cons, isRenderedJsx(alt)) || isEmptyBranch(alt, isRenderedJsx(cons))) {
    reportedCondNodes.add(expr);
    errors.push(
      `${rel}: JSX ternary with empty branch (undefined/null/false/empty) is forbidden (use maybe, matchKind, or when)`,
    );
  }
}

function checkJsxChildren(rel, children, errors, reportedLogicalNodes, reportedCondNodes) {
  for (const child of children ?? []) {
    if (child?.type !== "JSXExpressionContainer") {
      continue;
    }
    const expr = unwrapParens(child.expression);
    if (!expr) {
      continue;
    }
    if (expr.type === "LogicalExpression" && FORBIDDEN_LOGICAL_OPS.has(expr.operator)) {
      reportedLogicalNodes.add(expr);
      errors.push(
        `${rel}: JSX conditional rendering with "${expr.operator}" is forbidden (use matchKind, maybe, or when)`,
      );
    } else if (expr.type === "ConditionalExpression") {
      checkConditionalInJsx(rel, expr, errors, reportedCondNodes);
    }
  }
}

function checkStandaloneJsxExpr(rel, node, errors, reportedLogicalNodes, reportedCondNodes) {
  if (
    node.type === "LogicalExpression" &&
    FORBIDDEN_LOGICAL_OPS.has(node.operator) &&
    !reportedLogicalNodes.has(node) &&
    (isJsxNode(node.left) || isJsxNode(node.right))
  ) {
    reportedLogicalNodes.add(node);
    errors.push(
      `${rel}: JSX conditional rendering with "${node.operator}" is forbidden (use matchKind, maybe, or when)`,
    );
  } else if (node.type === "ConditionalExpression" && !reportedCondNodes.has(node)) {
    const consIsJsx = isRenderedJsx(node.consequent);
    const altIsJsx = isRenderedJsx(node.alternate);
    if (
      (consIsJsx && isEmptyBranch(node.alternate, true)) ||
      (altIsJsx && isEmptyBranch(node.consequent, true))
    ) {
      reportedCondNodes.add(node);
      errors.push(
        `${rel}: JSX ternary with empty branch (undefined/null/false/empty) is forbidden (use maybe, matchKind, or when)`,
      );
    }
  }
}

export function checkJsxProjection(parsedFiles) {
  const errors = [];
  for (const { rel, program } of parsedFiles) {
    if (!rel.endsWith(".tsx")) {
      continue;
    }
    const reportedLogicalNodes = new Set();
    const reportedCondNodes = new Set();
    walkAst(program, (node) => {
      if (node.type === "JSXElement" || node.type === "JSXFragment") {
        checkJsxChildren(rel, node.children, errors, reportedLogicalNodes, reportedCondNodes);
      } else {
        checkStandaloneJsxExpr(rel, node, errors, reportedLogicalNodes, reportedCondNodes);
      }
    });
  }
  return errors;
}
