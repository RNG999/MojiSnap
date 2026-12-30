import { walkAst } from "../shared/ast.mjs";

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

function isEmptyBranch(node) {
  const inner = unwrapParens(node);
  if (!inner) {
    return false;
  }
  if (inner.type === "Identifier" && inner.name === "undefined") {
    return true;
  }
  return inner.type === "Literal" && (inner.value === null || inner.value === false);
}

function checkConditionalInJsx(rel, expr, errors) {
  const cons = unwrapParens(expr.consequent);
  const alt = unwrapParens(expr.alternate);
  if (cons?.type === "ConditionalExpression" || alt?.type === "ConditionalExpression") {
    errors.push(
      `${rel}: nested ternary in JSX is forbidden (model exclusive states as a discriminated sum type and use matchKind)`,
    );
  } else if (isEmptyBranch(cons) || isEmptyBranch(alt)) {
    errors.push(
      `${rel}: JSX ternary with empty branch (undefined/null/false) is forbidden (use maybe, matchKind, or when)`,
    );
  }
}

function checkJsxChildren(rel, children, errors, reportedLogicalNodes) {
  for (const child of children ?? []) {
    if (child?.type !== "JSXExpressionContainer") {
      continue;
    }
    const expr = unwrapParens(child.expression);
    if (!expr) {
      continue;
    }
    if (expr.type === "LogicalExpression" && (expr.operator === "&&" || expr.operator === "||")) {
      reportedLogicalNodes.add(expr);
      errors.push(
        `${rel}: JSX conditional rendering with "${expr.operator}" is forbidden (use matchKind, maybe, or when)`,
      );
    } else if (expr.type === "ConditionalExpression") {
      checkConditionalInJsx(rel, expr, errors);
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
    walkAst(program, (node) => {
      if (node.type === "JSXElement" || node.type === "JSXFragment") {
        checkJsxChildren(rel, node.children, errors, reportedLogicalNodes);
      } else if (
        node.type === "LogicalExpression" &&
        (node.operator === "&&" || node.operator === "||") &&
        !reportedLogicalNodes.has(node) &&
        (isJsxNode(node.left) || isJsxNode(node.right))
      ) {
        reportedLogicalNodes.add(node);
        errors.push(
          `${rel}: JSX conditional rendering with "${node.operator}" is forbidden (use matchKind, maybe, or when)`,
        );
      }
    });
  }
  return errors;
}
