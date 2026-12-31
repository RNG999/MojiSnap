import { FUNCTION_NODES, walkAst } from "../shared/ast.mjs";
import { createExceptionFilter, loadAllow } from "../shared/config.mjs";
import { HANDLER_SEGMENTS } from "../shared/files.mjs";
import { collectGlobalUses, unwrapExpr } from "../shared/globals.mjs";

const reportWithExceptions = createExceptionFilter(import.meta.url);
const pureGlobals = loadAllow(import.meta.url);

const TIMERS = new Set(["setTimeout", "setInterval", "requestAnimationFrame"]);
const NONDETERMINISTIC = new Set([
  "Date.now",
  "Math.random",
  "crypto.getRandomValues",
  "crypto.randomUUID",
  "performance.now",
]);
const IMPURE_CONSTRUCTORS = new Set(["Date", "Promise"]);
const IMPURE_OWNERS = new Set(["Date", "Math", "crypto", "performance"]);
const WINDOW_NAMES = new Set(["window", "self", "globalThis", "frames", "parent", "top"]);

function rootName(node) {
  const expr = unwrapExpr(node);
  if (expr?.type === "MemberExpression") {
    return rootName(expr.object);
  }
  return expr?.type === "Identifier" ? expr.name : undefined;
}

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

function isPureLayer(rel) {
  return !rel.split("/").some((part) => HANDLER_SEGMENTS.has(part));
}

/**
 * Outside the handler layers a global is forbidden unless the .toml names it, whole ("Math") or
 * one member at a time ("Intl.Segmenter"): a list of what is forbidden cannot know every API.
 */
function unlisted({ path }) {
  const [head, member] = path;
  const dotted = `${head}.${member}`;
  if (pureGlobals.has(head) || pureGlobals.has(dotted)) {
    return undefined;
  }
  const isListedByMember = pureGlobals.some((allowed) => allowed.startsWith(`${head}.`));
  const name = isListedByMember && member !== undefined ? dotted : head;
  return [name, `"${name}" is not a global pure layers may use (effect/purity.toml lists them)`];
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
      const [kind, message] = impurity(use) ?? (isPureLayer(rel) ? unlisted(use) : undefined) ?? [];
      if (kind !== undefined) {
        fileErrors.push({ kind, message: `${rel}: ${message}` });
      }
    }
    reportWithExceptions(rel, fileErrors, errors);
  }
  return errors;
}
