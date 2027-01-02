import { FUNCTION_NODES, walkAst } from "../shared/ast.mjs";
import { createExceptionFilter, loadAllow } from "../shared/config.mjs";
import { collectGlobalUses } from "../shared/globals.mjs";
import { collectModuleSources } from "../shared/imports.mjs";

const reportWithExceptions = createExceptionFilter(import.meta.url);
const pureGlobals = loadAllow(import.meta.url);
const HINT =
  "effect/purity.toml lists what a file may use; pass it in, or read it from the handler's environment";

/**
 * A global is named by its first member ("chrome.storage", "Math.random"), since one member can
 * reach what the others cannot. `typeof x` only asks whether x exists and `v instanceof X` only
 * what v is, so each is its own kind.
 */
function globalName({ path, role }) {
  const [head = "globalThis", member] = path;
  if (role === "typeof") {
    return `typeof ${head}`;
  }
  const name = member === undefined ? head : `${head}.${member}`;
  return role === "instanceof" ? `instanceof ${name}` : name;
}

function isListed(use) {
  const [head] = use.path;
  return pureGlobals.has(head) || pureGlobals.has(globalName(use));
}

function isTypeOnly(node) {
  const specifiers = node.specifiers ?? [];
  return (
    node.type === "TSImportType" ||
    node.importKind === "type" ||
    node.exportKind === "type" ||
    (specifiers.length > 0 && specifiers.every((s) => (s.importKind ?? s.exportKind) === "type"))
  );
}

/** A package brings its own code, which no rule reads, so its name is judged like a global. */
function packageImports(program) {
  return collectModuleSources(program)
    .filter(({ spec, node }) => spec !== undefined && !spec.startsWith(".") && !isTypeOnly(node))
    .map(({ spec }) => `import ${spec}`);
}

/**
 * Every global and every package is forbidden unless the .toml names it, for every file or for
 * one: a list of what is forbidden cannot know every API.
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
    for (const kind of packageImports(program)) {
      if (!pureGlobals.has(kind)) {
        fileErrors.push({ kind, message: `${rel}: "${kind}" is forbidden (${HINT})` });
      }
    }
    reportWithExceptions(rel, fileErrors, errors);
  }
  return errors;
}
