import { walkAst } from "../shared/ast.mjs";
import { createExceptionFilter } from "../shared/config.mjs";

const reportWithExceptions = createExceptionFilter(import.meta.url);

const IMPURE_TIMER_CALLS = new Set(["setTimeout", "setInterval", "requestAnimationFrame"]);
const IMPURE_DOM_GLOBALS = new Set(["window", "document"]);

function checkFunctionAsync(rel, node, fileErrors) {
  if (
    (node.type === "FunctionDeclaration" ||
      node.type === "FunctionExpression" ||
      node.type === "ArrowFunctionExpression") &&
    node.async
  ) {
    fileErrors.push({
      kind: "async",
      message: `${rel}: async function is forbidden in pure layers (model effects via Freer)`,
    });
  }
}

function checkNewExpression(rel, node, fileErrors) {
  const callee = node.callee?.type === "Identifier" ? node.callee.name : "";
  if (callee === "Promise" || callee === "Date") {
    fileErrors.push({
      kind: `new ${callee}`,
      message: `${rel}: "new ${callee}()" is forbidden in pure layers`,
    });
  }
}

function checkImpureCall(rel, node, fileErrors) {
  if (node.callee?.type === "Identifier" && IMPURE_TIMER_CALLS.has(node.callee.name)) {
    fileErrors.push({
      kind: node.callee.name,
      message: `${rel}: "${node.callee.name}()" is forbidden in pure layers`,
    });
    return;
  }
  if (node.callee?.type !== "MemberExpression") {
    return;
  }
  const obj = node.callee.object?.type === "Identifier" ? node.callee.object.name : "";
  const prop = node.callee.property?.type === "Identifier" ? node.callee.property.name : "";
  if ((obj === "Date" && prop === "now") || (obj === "Math" && prop === "random")) {
    fileErrors.push({
      kind: `${obj}.${prop}`,
      message: `${rel}: "${obj}.${prop}()" is non-deterministic and forbidden in pure layers`,
    });
  }
}

function checkDomGlobal(rel, node, fileErrors) {
  if (
    node.type === "MemberExpression" &&
    node.object?.type === "Identifier" &&
    IMPURE_DOM_GLOBALS.has(node.object.name)
  ) {
    fileErrors.push({
      kind: node.object.name,
      message: `${rel}: direct "${node.object.name}.*" access is forbidden in pure layers`,
    });
  }
}

export function checkEffectPurity(parsedFiles) {
  const errors = [];
  for (const { rel, program } of parsedFiles) {
    const fileErrors = [];
    walkAst(program, (node) => {
      checkFunctionAsync(rel, node, fileErrors);
      if (node.type === "NewExpression") {
        checkNewExpression(rel, node, fileErrors);
      } else if (node.type === "CallExpression") {
        checkImpureCall(rel, node, fileErrors);
      } else {
        checkDomGlobal(rel, node, fileErrors);
      }
    });
    reportWithExceptions(rel, fileErrors, errors);
  }
  return errors;
}
