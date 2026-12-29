import { walkAst } from "../shared/ast.mjs";
import { createExceptionFilter } from "../shared/config.mjs";

const BANNED_EGRESS_GLOBALS = new Set(["XMLHttpRequest", "WebSocket", "EventSource"]);
const reportFetchExceptions = createExceptionFilter(import.meta.url);

function getObjectProp(objExpr, propName) {
  if (objExpr?.type !== "ObjectExpression") {
    return undefined;
  }
  return objExpr.properties.find(
    (p) =>
      p.type === "Property" &&
      ((p.key?.type === "Identifier" && p.key.name === propName) ||
        (p.key?.type === "Literal" && p.key.value === propName)),
  );
}

function checkFetchOptions(rel, node, errors) {
  const initArg = node.arguments?.[1];
  if (initArg?.type !== "ObjectExpression") {
    errors.push(`${rel}: fetch() must pass an explicit options object with credentials: "omit"`);
    return;
  }
  if (getObjectProp(initArg, "body")) {
    errors.push(
      `${rel}: fetch() with a request body is forbidden (noninterference: no data egress)`,
    );
  }
  const methodProp = getObjectProp(initArg, "method");
  if (
    methodProp &&
    !(
      methodProp.value?.type === "Literal" && String(methodProp.value.value).toUpperCase() === "GET"
    )
  ) {
    errors.push(`${rel}: fetch() must be GET-only (noninterference: no data egress)`);
  }
  const credProp = getObjectProp(initArg, "credentials");
  if (!(credProp?.value?.type === "Literal" && credProp.value.value === "omit")) {
    errors.push(`${rel}: fetch() must specify credentials: "omit" (noninterference)`);
  }
}

export function checkPrivacyNoninterference(parsedFiles) {
  const errors = [];
  for (const { rel, program } of parsedFiles) {
    const fetchLocationErrors = [];
    walkAst(program, (node) => {
      if (node.type === "NewExpression" && node.callee?.type === "Identifier") {
        if (BANNED_EGRESS_GLOBALS.has(node.callee.name)) {
          errors.push(`${rel}: ${node.callee.name} is forbidden (noninterference: no data egress)`);
        }
        return;
      }
      if (node.type !== "CallExpression") {
        return;
      }
      if (node.callee?.type === "Identifier" && node.callee.name === "fetch") {
        fetchLocationErrors.push(
          `${rel}: fetch() is forbidden outside allowed asset fetcher (noninterference)`,
        );
        checkFetchOptions(rel, node, errors);
        return;
      }
      if (
        node.callee?.type === "MemberExpression" &&
        node.callee.property?.type === "Identifier" &&
        node.callee.property.name === "sendBeacon"
      ) {
        errors.push(`${rel}: sendBeacon() is forbidden (noninterference: no data egress)`);
      }
    });
    reportFetchExceptions(rel, fetchLocationErrors, errors);
  }
  return errors;
}
