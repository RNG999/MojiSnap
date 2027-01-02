import { FUNCTION_NODES, walkAst } from "../shared/ast.mjs";

const HANDLE = "handle";
const FORWARDED = "forwarded";
const BIND = "bind";
const LOOPS = new Set([
  "ForStatement",
  "ForInStatement",
  "ForOfStatement",
  "WhileStatement",
  "DoWhileStatement",
]);

function isCallOf(node, name) {
  return (
    node?.type === "CallExpression" &&
    node.callee?.type === "Identifier" &&
    node.callee.name === name
  );
}

/** The names a module gives to `forwarded()`, the clause that resumes once, last. */
function forwardedNames(program) {
  const names = new Set();
  walkAst(program, (node) => {
    if (node.type === "VariableDeclarator" && isCallOf(node.init, FORWARDED)) {
      names.add(node.id?.name);
    }
  });
  return names;
}

/** Every use of `name` under `node`: the nodes above it, outermost first, each with its parent. */
function usesOf(node, name, parent, above = []) {
  if (!node || typeof node !== "object") {
    return [];
  }
  if (Array.isArray(node)) {
    return node.flatMap((item) => usesOf(item, name, parent, above));
  }
  if (node.type === "Identifier" && node.name === name) {
    return [{ above, parent }];
  }
  if (typeof node.type !== "string") {
    return Object.values(node).flatMap((value) => usesOf(value, name, parent, above));
  }
  const inside = [...above, { node, parent }];
  return Object.values(node).flatMap((value) => usesOf(value, name, node, inside));
}

function isBindContinuation({ node, parent }) {
  if (!isCallOf(parent, BIND)) {
    return false;
  }
  const [, continuation] = parent.arguments;
  return continuation === node;
}

/** Why this one use of `resume` may run more than once, if it may. */
function repeated({ above, parent }, name) {
  if (!isCallOf(parent, name)) {
    return "is handed on instead of being called";
  }
  if (above.some(({ node }) => LOOPS.has(node.type))) {
    return "is called in a loop";
  }
  const escapes = above.some(
    (step) => FUNCTION_NODES.has(step.node.type) && !isBindContinuation(step),
  );
  return escapes ? "is called in a function that is not the continuation of a bind" : undefined;
}

function clauseError(clause, forwarded) {
  if (isCallOf(clause, FORWARDED) || (clause.type === "Identifier" && forwarded.has(clause.name))) {
    return undefined;
  }
  if (!FUNCTION_NODES.has(clause.type)) {
    return "must be an inline function or forwarded()";
  }
  const [, resume, ...more] = clause.params;
  if (resume === undefined) {
    return undefined;
  }
  if (resume.type !== "Identifier" || more.length > 0) {
    return "must take resume as a plain second parameter, and no more";
  }
  const uses = usesOf(clause.body, resume.name, clause);
  const [first, ...others] = uses;
  if (others.length > 0) {
    return `names ${resume.name} ${uses.length} times`;
  }
  const why = first === undefined ? undefined : repeated(first, resume.name);
  return why === undefined ? undefined : `${resume.name} ${why}`;
}

/**
 * A clause of `handle` resumes the rest of the program at most once. A handler that finishes a
 * job when its body ends does so once only while no clause around it runs the body's rest twice.
 */
export function checkResumedOnce(parsedFiles) {
  const errors = [];
  for (const { rel, program } of parsedFiles) {
    const forwarded = forwardedNames(program);
    walkAst(program, (node) => {
      if (!isCallOf(node, HANDLE)) {
        return;
      }
      const [, , clauses] = node.arguments;
      if (clauses?.type !== "ObjectExpression") {
        errors.push(
          `${rel}: the clauses of handle must be written inline as an object (a table made elsewhere cannot be checked)`,
        );
        return;
      }
      for (const property of clauses.properties) {
        if (property.type !== "Property") {
          errors.push(`${rel}: the clauses of handle must be listed one by one, without a spread`);
          continue;
        }
        const why = clauseError(property.value, forwarded);
        if (why !== undefined) {
          const kind = property.key?.name ?? property.key?.value;
          errors.push(
            `${rel}: the clause of handle for "${kind}" ${why} (a clause resumes at most once)`,
          );
        }
      }
    });
  }
  return errors;
}
