import { FUNCTION_NODES } from "../shared/ast.mjs";
import { createExceptionFilter, listExceptions, loadAllow } from "../shared/config.mjs";
import { collectBindingUses, originOf } from "../shared/globals.mjs";
import { isModuleLevel } from "../shared/scopes.mjs";

const reportWithExceptions = createExceptionFilter(import.meta.url);
const readsNothingOutside = loadAllow(import.meta.url);
const grantedByPurity = listExceptions(new URL("purity.mjs", import.meta.url));

/** "Promise.reject" and "instanceof HTMLElement" are judged by their first word. */
function isAmbient(kind) {
  return !readsNothingOutside.has(kind.split(/[ .]/u)[0]);
}

export function ambientGrants(exceptions) {
  const grants = new Map();
  for (const { files = [], what = [] } of exceptions) {
    for (const file of files) {
      grants.set(file, [...(grants.get(file) ?? []), ...what.filter(isAmbient)]);
    }
  }
  return grants;
}

const COLLECTIONS = new Set(["Map", "Set", "WeakMap", "WeakSet"]);

function makesCollection(node) {
  return node?.type === "NewExpression" && COLLECTIONS.has(node.callee?.name);
}

/** A collection made when the module loads, not one a function makes each time it is called. */
function holdsCollection(node) {
  if (node === null || typeof node !== "object" || FUNCTION_NODES.has(node.type)) {
    return false;
  }
  return makesCollection(node) || Object.values(node).flat().some(holdsCollection);
}

/** `const HOSTS: ReadonlySet<string> = new Set([...])`: the type keeps it from being written to. */
function isReadonlyCollection({ id, init }) {
  const annotated = id.typeAnnotation?.typeAnnotation?.typeName?.name;
  return makesCollection(init) && readsNothingOutside.has(annotated);
}

/**
 * State at the top of a module is reached by importing it, as a global is by naming it, so a
 * handler that keeps some there depends on more than the environment it is run with. A runner is
 * run at a state it is given (Ahman & Bauer, Runners in Action, ESOP 2020, 3.1 and 3.2).
 */
export function moduleState(program) {
  const declarations = program.body
    .map((statement) => statement.declaration ?? statement)
    .filter((statement) => statement.type === "VariableDeclaration" && !statement.declare);
  const writable = declarations.flatMap((statement) =>
    statement.declarations
      .filter(
        (declarator) =>
          statement.kind !== "const" ||
          (holdsCollection(declarator.init) && !isReadonlyCollection(declarator)),
      )
      .map((declarator) => `${statement.kind} ${declarator.id.name ?? "{…}"}`),
  );
  return [...writable, ...writesThroughModuleNames(program)];
}

/**
 * `holder.value = 1`: an object at the top of a module, or one imported, used as a place to keep
 * state. The name is resolved in its scope and followed back through other names for it.
 */
function writesThroughModuleNames(program) {
  return collectBindingUses(program)
    .filter(({ written, path }) => written && path.length > 1)
    .map(({ binding }) => originOf(binding))
    .filter(isModuleLevel)
    .map(({ name }) => `write through ${name}`);
}

/**
 * Ambient authority is what a file gets by naming it: a global or a package. Only the files of
 * effect/ambient.toml may be granted it by effect/purity.toml; every other file is handed what it
 * uses. A wrapper that narrows what it is handed holds only while nothing below can name the
 * original (Devriese, Birkedal & Piessens, EuroS&P 2016, section 2, after Example 2).
 */
export function checkAmbientAuthority(parsedFiles) {
  const errors = [];
  const grants = ambientGrants(grantedByPurity);
  for (const { rel, program } of parsedFiles) {
    const violations = [
      ...(grants.get(rel) ?? []).map(
        (kind) =>
          `effect/purity.toml: "${kind}" is ambient authority, which "${rel}" may not be granted; hand it in from an entrypoint`,
      ),
      ...moduleState(program).map(
        (binding) =>
          `${rel}: "${binding}" makes state at the top of a module, which any importer reaches; take the state from the environment, or give a constant collection a type effect/ambient.toml lists`,
      ),
    ].map((message) => ({ kind: "ambient authority", message }));
    reportWithExceptions(rel, violations, errors);
  }
  return errors;
}
