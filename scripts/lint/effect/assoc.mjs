import { walkAst } from "../shared/ast.mjs";

function isFlatMapCall(node) {
  return (
    node?.type === "CallExpression" &&
    node.callee?.type === "Identifier" &&
    node.callee.name === "flatMap"
  );
}

export function checkRightAssocFlatMap(parsedFiles) {
  const errors = [];
  for (const { rel, program } of parsedFiles) {
    walkAst(program, (node) => {
      if (isFlatMapCall(node) && isFlatMapCall(node.arguments?.[0])) {
        errors.push(
          `${rel}: left-associated flatMap(flatMap(...), ...) is forbidden (O(n^2) continuation nesting; write right-associated)`,
        );
      }
    });
  }
  return errors;
}
