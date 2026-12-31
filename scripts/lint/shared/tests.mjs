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
    if (node.type === "CallExpression" && isWanted(node)) {
      found = true;
    }
  });
  return found;
}

/**
 * The co-located tests of `rel` that really test it: they import the module and make at least
 * one call of one of `kinds` (propertyAssertion, expectation). An empty file beside the source
 * does not count.
 */
export function coLocatedTests(rel, parsedTestFiles, suffixes, kinds) {
  const moduleBase = path.posix.join(path.posix.dirname(rel), path.parse(rel).name);
  return parsedTestFiles.filter((test) => {
    const judges = kinds.map((kind) => kind(test.program));
    return (
      suffixes.some((suffix) => test.rel === `${moduleBase}${suffix}`) &&
      importsModule(test.rel, test.program, moduleBase) &&
      calls(test.program, (call) => judges.some((judge) => judge(call)))
    );
  });
}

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

/** Judges whether a call is fast-check's assert(), under whatever name the module imported it. */
export function propertyAssertion(program) {
  const { namespaces, asserts } = propertyBindings(program);
  return ({ callee }) =>
    callee.type === "Identifier"
      ? asserts.has(callee.name)
      : callee.type === "MemberExpression" &&
        callee.object.type === "Identifier" &&
        namespaces.has(callee.object.name) &&
        (callee.property.name ?? callee.property.value) === "assert";
}

/** Judges whether a call is expect(). */
export function expectation() {
  return ({ callee }) => callee.type === "Identifier" && callee.name === "expect";
}
