import { walkAst } from "../shared/ast.mjs";
import { otherThanCalls, usesOfImport } from "../shared/uses.mjs";

const BIND = ["bind"];

function isFlatMapCall(node) {
  return (
    node?.type === "CallExpression" &&
    node.callee?.type === "Identifier" &&
    node.callee.name === "bind"
  );
}

export function checkRightAssocFlatMap(parsedFiles) {
  const errors = [];
  for (const { rel, program } of parsedFiles) {
    errors.push(
      ...otherThanCalls(usesOfImport(program, BIND), BIND).map(
        () =>
          `${rel}: bind must be called as bind(...), not handed on (a call made elsewhere could nest it to the left)`,
      ),
    );
    walkAst(program, (node) => {
      if (isFlatMapCall(node) && isFlatMapCall(node.arguments?.[0])) {
        errors.push(
          `${rel}: left-associated bind(bind(...), ...) is forbidden (O(n^2) continuation nesting; write right-associated)`,
        );
      }
    });
  }
  return errors;
}
