import { walkAst } from "../shared/ast.mjs";

const PROPERTY_MODULE = "fast-check";

function propertyBindings(program) {
  const namespaces = new Set();
  const asserts = new Set();
  for (const statement of program.body) {
    if (statement.type !== "ImportDeclaration" || statement.source.value !== PROPERTY_MODULE) {
      continue;
    }
    for (const spec of statement.specifiers) {
      const imported = spec.imported?.name ?? spec.imported?.value;
      if (spec.type === "ImportSpecifier" && imported === "assert") {
        asserts.add(spec.local.name);
      } else {
        namespaces.add(spec.local.name);
      }
    }
  }
  return { namespaces, asserts };
}

function isPropertyAssert(node, { namespaces, asserts }) {
  if (node?.type !== "CallExpression") {
    return false;
  }
  const { callee } = node;
  if (callee.type === "Identifier") {
    return asserts.has(callee.name);
  }
  return (
    callee.type === "MemberExpression" &&
    callee.object.type === "Identifier" &&
    namespaces.has(callee.object.name) &&
    (callee.property.name ?? callee.property.value) === "assert"
  );
}

/** fast-check's assert() returns a Promise: unless awaited, a failing property is reported as a passing test. */
export function checkAwaitedProperties(parsedTestFiles) {
  const errors = [];
  for (const { rel, program } of parsedTestFiles) {
    const bindings = propertyBindings(program);
    const awaited = new Set();
    walkAst(program, (node) => {
      if (node.type === "AwaitExpression") {
        awaited.add(node.argument);
      } else if (isPropertyAssert(node, bindings) && !awaited.has(node)) {
        errors.push(`${rel}: fc.assert() must be awaited (a failing property would pass silently)`);
      }
    });
  }
  return errors;
}
