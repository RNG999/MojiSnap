import { walkAst } from "../shared/ast.mjs";

function isEffectGenCall(node) {
  return (
    node?.type === "CallExpression" &&
    node.callee?.type === "MemberExpression" &&
    node.callee.object?.type === "Identifier" &&
    node.callee.object.name === "Effect" &&
    node.callee.property?.name === "gen"
  );
}

function rebinding(node) {
  if (node.type === "AssignmentExpression" || node.type === "UpdateExpression") {
    return "an assignment";
  }
  if (node.type === "VariableDeclaration" && node.kind !== "const") {
    return `a ${node.kind} declaration`;
  }
  return undefined;
}

/** Effect.gen replays its block from the start for every continuation, so the block must not rebind. */
export function checkReplayableGen(parsedFiles) {
  const errors = [];
  for (const { rel, program } of parsedFiles) {
    walkAst(program, (node) => {
      if (!isEffectGenCall(node)) {
        return;
      }
      const [block] = node.arguments;
      if (block?.type !== "FunctionExpression" || !block.generator) {
        errors.push(
          `${rel}: Effect.gen must be given an inline function* (a block defined elsewhere cannot be checked)`,
        );
        return;
      }
      walkAst(block.body, (inner) => {
        const found = rebinding(inner);
        if (found) {
          errors.push(
            `${rel}: ${found} inside Effect.gen is forbidden (the block is replayed; use const and yield*)`,
          );
        }
      });
    });
  }
  return errors;
}
