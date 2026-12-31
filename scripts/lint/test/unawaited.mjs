import { walkAst } from "../shared/ast.mjs";
import { propertyAssertion } from "../shared/tests.mjs";

/** fast-check's assert() returns a Promise: unless awaited, a failing property is reported as a passing test. */
export function checkAwaitedProperties(parsedTestFiles) {
  const errors = [];
  for (const { rel, program } of parsedTestFiles) {
    const isPropertyAssert = propertyAssertion(program);
    const awaited = new Set();
    walkAst(program, (node) => {
      if (node.type === "AwaitExpression") {
        awaited.add(node.argument);
      } else if (node.type === "CallExpression" && isPropertyAssert(node) && !awaited.has(node)) {
        errors.push(`${rel}: fc.assert() must be awaited (a failing property would pass silently)`);
      }
    });
  }
  return errors;
}
