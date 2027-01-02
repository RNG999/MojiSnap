import { walkAst } from "../shared/ast.mjs";
import { createExceptionFilter } from "../shared/config.mjs";

const reportWithExceptions = createExceptionFilter(import.meta.url);

function isPromiseReject(node) {
  return (
    node.type === "CallExpression" &&
    node.callee?.type === "MemberExpression" &&
    node.callee.object?.type === "Identifier" &&
    node.callee.object.name === "Promise" &&
    !node.callee.computed &&
    node.callee.property?.name === "reject"
  );
}

function takesReject(node) {
  if (node.type !== "NewExpression" || node.callee?.type !== "Identifier") {
    return false;
  }
  if (node.callee.name !== "Promise") {
    return false;
  }
  const [executor] = node.arguments;
  if (executor?.params === undefined) {
    return true;
  }
  const [, reject] = executor.params;
  return reject !== undefined;
}

/** A rejection is a throw that the caller meets at its `await`, so it is held to the same rule. */
export function checkNoThrow(parsedFiles) {
  const errors = [];
  for (const { rel, program } of parsedFiles) {
    const fileErrors = [];
    walkAst(program, (node) => {
      if (node.type === "ThrowStatement") {
        fileErrors.push({
          kind: "throw",
          message: `${rel}: throw statement is forbidden (return Result<T, E>)`,
        });
      }
      if (isPromiseReject(node) || takesReject(node)) {
        fileErrors.push({
          kind: "reject",
          message: `${rel}: rejecting a promise is forbidden, as a throw is (resolve with Result<T, E>)`,
        });
      }
    });
    reportWithExceptions(rel, fileErrors, errors);
  }
  return errors;
}
