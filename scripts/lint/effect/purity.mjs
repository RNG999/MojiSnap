import { FUNCTION_NODES, walkAst } from "../shared/ast.mjs";
import { createExceptionFilter, loadAllow } from "../shared/config.mjs";
import { collectGlobalUses } from "../shared/globals.mjs";

const reportWithExceptions = createExceptionFilter(import.meta.url);
const pureGlobals = loadAllow(import.meta.url);
const HINT =
  "effect/purity.toml lists what a file may use; pass it in, or read it from the handler's environment";

/**
 * A global is named by its first member ("chrome.storage", "Math.random"), since one member can
 * reach what the others cannot. `typeof x` only asks whether x exists, so it is its own kind.
 */
function globalName({ path, role }) {
  const [head = "globalThis", member] = path;
  if (role === "typeof") {
    return `typeof ${head}`;
  }
  return member === undefined ? head : `${head}.${member}`;
}

function isListed(use) {
  const [head] = use.path;
  return pureGlobals.has(head) || pureGlobals.has(globalName(use));
}

/**
 * Every global is forbidden unless the .toml names it, for every file or for one: a list of what
 * is forbidden cannot know every API.
 */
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
      if (!isListed(use)) {
        const kind = globalName(use);
        fileErrors.push({ kind, message: `${rel}: global "${kind}" is forbidden (${HINT})` });
      }
    }
    reportWithExceptions(rel, fileErrors, errors);
  }
  return errors;
}
