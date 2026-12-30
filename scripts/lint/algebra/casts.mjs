import { walkAst } from "../shared/ast.mjs";
import { createExceptionFilter } from "../shared/config.mjs";

const reportWithExceptions = createExceptionFilter(import.meta.url);

function isConstAssertion(node) {
  return (
    node.typeAnnotation?.type === "TSTypeReference" &&
    node.typeAnnotation.typeName?.type === "Identifier" &&
    node.typeAnnotation.typeName.name === "const"
  );
}

export function checkNoTypeCasts(parsedFiles) {
  const errors = [];
  for (const { rel, program } of parsedFiles) {
    const fileErrors = [];
    walkAst(program, (node) => {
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
    reportWithExceptions(rel, fileErrors, errors);
  }
  return errors;
}
