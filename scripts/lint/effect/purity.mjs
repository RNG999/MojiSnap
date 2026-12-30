import { FUNCTION_NODES, walkAst } from "../shared/ast.mjs";
import { createExceptionFilter } from "../shared/config.mjs";
import { collectGlobalUses, unwrapExpr } from "../shared/globals.mjs";

const reportWithExceptions = createExceptionFilter(import.meta.url);

const TIMERS = new Set(["setTimeout", "setInterval", "requestAnimationFrame"]);
/** Globals that give a different answer on every call. */
const NONDETERMINISTIC = new Set([
  "Date.now",
  "Math.random",
  "crypto.getRandomValues",
  "crypto.randomUUID",
  "performance.now",
]);
/** Constructing one of these reads the clock or starts work that finishes later. */
const IMPURE_CONSTRUCTORS = new Set(["Date", "Promise"]);
/** Objects whose impure members can be reached later through an alias (`const D = Date`). */
const IMPURE_OWNERS = new Set(["Date", "Math", "crypto", "performance"]);
const WINDOW_NAMES = new Set(["window", "self", "globalThis", "frames", "parent", "top"]);

/** The identifier an access starts from: `window` in `window.a.b()`. */
function rootName(node) {
  const expr = unwrapExpr(node);
  if (expr?.type === "MemberExpression") {
    return rootName(expr.object);
  }
  return expr?.type === "Identifier" ? expr.name : undefined;
}

/** What a use of a global does that a pure function may not, as [kind, message], or undefined. */
function impurity({ path, role, node }) {
  const [head, member] = path;
  const dotted = `${head}.${member}`;
  if (TIMERS.has(head)) {
    return [head, `"${head}()" is forbidden in pure layers`];
  }
  if (NONDETERMINISTIC.has(dotted)) {
    return [dotted, `"${dotted}()" is non-deterministic and forbidden in pure layers`];
  }
  if (role === "new" && member === undefined && IMPURE_CONSTRUCTORS.has(head)) {
    return [`new ${head}`, `"new ${head}()" is forbidden in pure layers`];
  }
  if (role === "value" && member === undefined && IMPURE_OWNERS.has(head)) {
    return [head, `"${head}" escapes as a value, so its impure members cannot be tracked`];
  }
  if (head === "document") {
    return ["document", 'direct "document.*" access is forbidden in pure layers'];
  }
  const accessed = role === "call" || role === "new" ? node.callee : node;
  if (WINDOW_NAMES.has(rootName(accessed))) {
    return ["window", 'direct "window.*" access is forbidden in pure layers'];
  }
  return undefined;
}

export function checkEffectPurity(parsedFiles) {
  const errors = [];
  for (const { rel, program } of parsedFiles) {
    const fileErrors = [];
    walkAst(program, (node) => {
      if (FUNCTION_NODES.has(node.type) && node.async) {
        fileErrors.push({
          kind: "async",
          message: `${rel}: async function is forbidden in pure layers (model effects via Freer)`,
        });
      }
    });
    for (const use of collectGlobalUses(program)) {
      const [kind, message] = impurity(use) ?? [];
      if (kind !== undefined) {
        fileErrors.push({ kind, message: `${rel}: ${message}` });
      }
    }
    reportWithExceptions(rel, fileErrors, errors);
  }
  return errors;
}
