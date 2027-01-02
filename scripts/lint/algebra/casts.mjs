import { walkAst } from "../shared/ast.mjs";
import { createExceptionFilter } from "../shared/config.mjs";
import { otherThanCalls, usesOfGlobal } from "../shared/uses.mjs";

const JSON_PARSE = ["JSON", "parse"];

const reportWithExceptions = createExceptionFilter(import.meta.url);

function isConstAssertion(node) {
  return (
    node.typeAnnotation?.type === "TSTypeReference" &&
    node.typeAnnotation.typeName?.type === "Identifier" &&
    node.typeAnnotation.typeName.name === "const"
  );
}

/** `JSON.parse(…)` and `response.json()` return `any`, which a type annotation turns into a cast. */
function anySourceName(node) {
  if (node.type !== "CallExpression" || node.callee?.type !== "MemberExpression") {
    return undefined;
  }
  const { object, property } = node.callee;
  if (object?.name === "JSON" && property?.name === "parse") {
    return "JSON.parse()";
  }
  return property?.name === "json" ? ".json()" : undefined;
}

function unwrapAwait(node) {
  return node?.type === "AwaitExpression" ? node.argument : node;
}

export function checkNoTypeCasts(parsedFiles) {
  const errors = [];
  for (const { rel, program } of parsedFiles) {
    const fileErrors = [];
    const boundAsUnknown = new Set();
    walkAst(program, (node) => {
      if (
        node.type === "VariableDeclarator" &&
        node.id?.typeAnnotation?.typeAnnotation?.type === "TSUnknownKeyword"
      ) {
        boundAsUnknown.add(unwrapAwait(node.init));
      }
      const anySource = anySourceName(node);
      if (anySource && !boundAsUnknown.has(node)) {
        errors.push(
          `${rel}: ${anySource} returns any; bind it to a const annotated ": unknown" and narrow it`,
        );
      }
      if (node.type === "TSAsExpression" && !isConstAssertion(node)) {
        fileErrors.push({
          kind: "as",
          message: `${rel}: type cast (as) is forbidden (use type guards or smart constructors)`,
        });
      }
      if (node.type === "TSTypeAssertion") {
        fileErrors.push({
          kind: "<T>",
          message: `${rel}: angle-bracket type cast is forbidden (use type guards)`,
        });
      }
    });
    for (const { path } of otherThanCalls(usesOfGlobal(program, JSON_PARSE), JSON_PARSE)) {
      errors.push(
        `${rel}: ${path.join(".")} must be called as JSON.parse(...), not handed on or reached another way (its result is any)`,
      );
    }
    reportWithExceptions(rel, fileErrors, errors);
  }
  return errors;
}
