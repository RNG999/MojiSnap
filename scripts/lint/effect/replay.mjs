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

/** Effect.gen replays its block from the start for every continuation, so the block must not rebind. */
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

function namedFunction(node) {
  if (node.type === "FunctionDeclaration" && node.id) {
    return { name: node.id.name, body: node.body };
  }
  const isFunction =
    node.init?.type === "ArrowFunctionExpression" || node.init?.type === "FunctionExpression";
  if (node.type === "VariableDeclarator" && node.id?.type === "Identifier" && isFunction) {
    return { name: node.id.name, body: node.init.body };
  }
  return undefined;
}

function delegatesTo(node, name) {
  return (
    node.type === "YieldExpression" &&
    node.delegate &&
    node.argument?.type === "CallExpression" &&
    node.argument.callee?.type === "Identifier" &&
    node.argument.callee.name === name
  );
}

/**
 * A block that yields to the function it stands in is replayed once for every level of the
 * recursion, so n levels cost n² steps (measured: 2000 levels, 838 ms against 2 ms with bind).
 */
export function checkNoRecursionInGen(parsedFiles) {
  const errors = [];
  for (const { rel, program } of parsedFiles) {
    walkAst(program, (node) => {
      const found = namedFunction(node);
      if (!found) {
        return;
      }
      walkAst(found.body, (inner) => {
        if (!isEffectGenCall(inner)) {
          return;
        }
        walkAst(inner.arguments[0]?.body, (yielded) => {
          if (delegatesTo(yielded, found.name)) {
            errors.push(
              `${rel}: "${found.name}" yields to itself inside Effect.gen (each level replays the block, n² steps; recurse with bind)`,
            );
          }
        });
      });
    });
  }
  return errors;
}
