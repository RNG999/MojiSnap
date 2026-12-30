import { walkAst } from "../shared/ast.mjs";
import { coLocatedTests, isExpectation, isPropertyAssertion } from "../shared/tests.mjs";

const WIRE_BUILDERS = new Set(["createWire", "composeWire"]);

function definesWire(program) {
  let found = false;
  walkAst(program, (node) => {
    if (
      node.type === "CallExpression" &&
      node.callee?.type === "Identifier" &&
      WIRE_BUILDERS.has(node.callee.name)
    ) {
      found = true;
    }
    if (
      node.type === "TSTypeReference" &&
      node.typeName?.type === "Identifier" &&
      node.typeName.name === "Wire"
    ) {
      found = true;
    }
  });
  return found;
}

const isCheck = (callee) => isExpectation(callee) || isPropertyAssertion(callee);

export function checkWireTestObligation(parsedFiles, parsedTestFiles) {
  const errors = [];
  for (const { rel, program } of parsedFiles) {
    if (!definesWire(program)) {
      continue;
    }
    if (coLocatedTests(rel, parsedTestFiles, [".test.ts", ".pbt.ts"], isCheck).length === 0) {
      errors.push(
        `${rel}: module defines a Wire but has no co-located .test.ts or .pbt.ts that imports it and checks its behavior/laws`,
      );
    }
  }
  return errors;
}
