import path from "node:path";
import { walkAst } from "./ast.mjs";

function importsModule(testRel, program, moduleBase) {
  return program.body.some(
    (stmt) =>
      stmt.type === "ImportDeclaration" &&
      stmt.importKind !== "type" &&
      typeof stmt.source.value === "string" &&
      stmt.source.value.startsWith(".") &&
      path.posix.join(path.posix.dirname(testRel), stmt.source.value) === moduleBase,
  );
}

function calls(program, isWanted) {
  let found = false;
  walkAst(program, (node) => {
    if (node.type === "CallExpression" && isWanted(node.callee)) {
      found = true;
    }
  });
  return found;
}

/**
 * The co-located tests of `rel` that really test it: they import the module and make at least
 * one call accepted by `isAssertion`. An empty file beside the source does not count.
 */
export function coLocatedTests(rel, parsedTestFiles, suffixes, isAssertion) {
  const moduleBase = path.posix.join(path.posix.dirname(rel), path.parse(rel).name);
  return parsedTestFiles.filter(
    (test) =>
      suffixes.some((suffix) => test.rel === `${moduleBase}${suffix}`) &&
      importsModule(test.rel, test.program, moduleBase) &&
      calls(test.program, isAssertion),
  );
}

/** `fc.assert(...)`: a property that is actually checked. */
export function isPropertyAssertion(callee) {
  return (
    callee?.type === "MemberExpression" &&
    callee.object?.name === "fc" &&
    callee.property?.name === "assert"
  );
}

/** `expect(...)`. */
export function isExpectation(callee) {
  return callee?.type === "Identifier" && callee.name === "expect";
}
