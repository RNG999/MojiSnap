import { FUNCTION_NODES } from "../shared/ast.mjs";
import { coLocatedTests, isPropertyAssertion } from "../shared/tests.mjs";

const UPDATE_NAME_RE = /^update[A-Z]/u;

function returnsTransition(fnNode) {
  const ret = fnNode.returnType?.typeAnnotation;
  return (
    ret?.type === "TSTypeReference" &&
    ret.typeName?.type === "Identifier" &&
    ret.typeName.name === "Transition"
  );
}

function isUpdateTransition(stmt) {
  if (stmt.type !== "ExportNamedDeclaration" || !stmt.declaration) {
    return false;
  }
  const { declaration } = stmt;
  const candidates =
    declaration.type === "VariableDeclaration"
      ? declaration.declarations.map((d) => [d.id?.name, d.init])
      : [[declaration.id?.name, declaration]];
  return candidates.some(
    ([name, fn]) =>
      UPDATE_NAME_RE.test(name ?? "") && FUNCTION_NODES.has(fn?.type) && returnsTransition(fn),
  );
}

export function checkUpdateTestObligation(parsedFiles, parsedTestFiles) {
  const errors = [];
  for (const { rel, program } of parsedFiles) {
    if (!program.body.some(isUpdateTransition)) {
      continue;
    }
    if (coLocatedTests(rel, parsedTestFiles, [".pbt.ts"], isPropertyAssertion).length === 0) {
      errors.push(
        `${rel}: module defines an update transition but has no co-located .pbt.ts that imports it and checks a property with fc.assert`,
      );
    }
  }
  return errors;
}
