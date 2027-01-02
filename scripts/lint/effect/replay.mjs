import { walkAst } from "../shared/ast.mjs";
import { otherThanCalls, usesOfImport } from "../shared/uses.mjs";

const EFFECT_GEN = ["Effect", "gen"];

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

/**
 * Effect.gen runs its block again from the start when a continuation is called a second time, so
 * the block must do the same thing each time: it must not rebind.
 */
export function checkReplayableGen(parsedFiles) {
  const errors = [];
  for (const { rel, program } of parsedFiles) {
    for (const { path } of otherThanCalls(usesOfImport(program, EFFECT_GEN), EFFECT_GEN)) {
      errors.push(
        `${rel}: ${path.join(".")} must be called as Effect.gen(function* () {…}), not handed on or reached another way (its block could not be checked)`,
      );
    }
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
