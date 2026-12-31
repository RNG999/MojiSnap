import { FUNCTION_NODES, walkAst } from "../shared/ast.mjs";
import { coLocatedTests, expectation, propertyAssertion } from "../shared/tests.mjs";

const WIRE_TYPE = "Wire";

function isWireType(typeNode) {
  return (
    typeNode?.type === "TSTypeReference" &&
    typeNode.typeName?.type === "Identifier" &&
    typeNode.typeName.name === WIRE_TYPE
  );
}

function wireBuilders(parsedFiles) {
  const names = new Set();
  for (const { program } of parsedFiles) {
    walkAst(program, (node) => {
      if (node.type === "FunctionDeclaration" && isWireType(node.returnType?.typeAnnotation)) {
        names.add(node.id?.name);
      }
      if (
        node.type === "VariableDeclarator" &&
        FUNCTION_NODES.has(node.init?.type) &&
        isWireType(node.init.returnType?.typeAnnotation)
      ) {
        names.add(node.id?.name);
      }
    });
  }
  return names;
}

function definesWire(program, builders) {
  let found = false;
  walkAst(program, (node) => {
    if (
      node.type === "CallExpression" &&
      node.callee?.type === "Identifier" &&
      builders.has(node.callee.name)
    ) {
      found = true;
    }
    if (isWireType(node)) {
      found = true;
    }
  });
  return found;
}

export function checkWireTestObligation(parsedFiles, parsedTestFiles) {
  const errors = [];
  const builders = wireBuilders(parsedFiles);
  for (const { rel, program } of parsedFiles) {
    if (!definesWire(program, builders)) {
      continue;
    }
    if (
      coLocatedTests(
        rel,
        parsedTestFiles,
        [".test.ts", ".pbt.ts"],
        [expectation, propertyAssertion],
      ).length === 0
    ) {
      errors.push(
        `${rel}: module defines a Wire but has no co-located .test.ts or .pbt.ts that imports it and checks its behavior/laws`,
      );
    }
  }
  return errors;
}
