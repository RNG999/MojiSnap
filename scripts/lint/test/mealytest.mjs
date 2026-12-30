import { coLocatedTests, isPropertyAssertion } from "../shared/tests.mjs";

const MEALY_UPDATE_RE = /^update[A-Z]/u;
const FUNCTIONS = new Set(["FunctionDeclaration", "FunctionExpression", "ArrowFunctionExpression"]);

function returnsTransition(fnNode) {
  const ret = fnNode.returnType?.typeAnnotation;
  return (
    ret?.type === "TSTypeReference" &&
    ret.typeName?.type === "Identifier" &&
    ret.typeName.name === "Transition"
  );
}

/** `export function updateX(): Transition` and `export const updateX = (): Transition => …`. */
function isMealyUpdate(stmt) {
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
      MEALY_UPDATE_RE.test(name ?? "") && FUNCTIONS.has(fn?.type) && returnsTransition(fn),
  );
}

export function checkMealyTestObligation(parsedFiles, parsedTestFiles) {
  const errors = [];
  for (const { rel, program } of parsedFiles) {
    if (!program.body.some(isMealyUpdate)) {
      continue;
    }
    if (coLocatedTests(rel, parsedTestFiles, [".pbt.ts"], isPropertyAssertion).length === 0) {
      errors.push(
        `${rel}: module defines a Mealy update transition but has no co-located .pbt.ts that imports it and checks a property with fc.assert`,
      );
    }
  }
  return errors;
}
