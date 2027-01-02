import { FUNCTION_NODES, walkAst } from "../shared/ast.mjs";
import { COLLECTIONS, collectWritable, isWritableType, typeNamesIn } from "../shared/mutable.mjs";
import { createExceptionFilter, listExceptions, loadAllow } from "../shared/config.mjs";
import { originOf, staticString, unwrapExpr } from "../shared/globals.mjs";
import { collectBindingUses } from "../shared/uses.mjs";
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

function makesCollection(node) {
  return node?.type === "NewExpression" && COLLECTIONS.has(node.callee?.name);
}

/**
 * A regular expression with `g` or `y` keeps where it last matched in `lastIndex`, and the next
 * `exec` starts there (ECMAScript, RegExpBuiltinExec). Flags that cannot be read count as those.
 */
function isStatefulRegExp(node) {
  if (node?.type === "Literal" && node.regex) {
    return /[gy]/u.test(node.regex.flags);
  }
  if (node?.type !== "NewExpression" || node.callee?.name !== "RegExp") {
    return false;
  }
  const [, flags] = node.arguments;
  return flags !== undefined && /[gy]/u.test(staticString(flags) ?? "g");
}

function makesState(node, makers) {
  return (
    makesCollection(node) ||
    isStatefulRegExp(node) ||
    (node?.type === "CallExpression" && makers.has(node.callee?.name))
  );
}

/** State made when the module loads, not what a function makes each time it is called. */
function holdsState(node, makers) {
  if (node === null || typeof node !== "object" || FUNCTION_NODES.has(node.type)) {
    return false;
  }
  return (
    makesState(node, makers) ||
    Object.values(node)
      .flat()
      .some((inner) => holdsState(inner, makers))
  );
}

const LITERALS = new Set(["ObjectExpression", "ArrayExpression"]);
const TYPE_DECLARATIONS = new Set(["TSInterfaceDeclaration", "TSTypeAliasDeclaration"]);

/** The types this module declares or imports: their properties are readonly by algebra/immutability. */
function ownTypeNames(program) {
  return new Set(
    program.body.flatMap((statement) => {
      const declared = statement.declaration ?? statement;
      if (declared.type === "ImportDeclaration") {
        return declared.specifiers.map((specifier) => specifier.local.name);
      }
      return TYPE_DECLARATIONS.has(declared.type) ? [declared.id.name] : [];
    }),
  );
}

/**
 * A type that stops writes: `readonly T[]`, one of the module's own, or one effect/ambient.toml
 * lists; and nothing it names is a type that can be written to somewhere further in.
 */
function stopsWrites(typeNode, ownTypes, writable) {
  if (typeNamesIn(typeNode).some((name) => writable.types.has(name))) {
    return false;
  }
  if (typeNode?.type === "TSTypeOperator") {
    return typeNode.operator === "readonly";
  }
  const name = typeNode?.type === "TSTypeReference" ? typeNode.typeName?.name : undefined;
  return ownTypes.has(name) || readsNothingOutside.has(name);
}

function isConstAssertion(node) {
  return node?.type === "TSAsExpression" && node.typeAnnotation?.typeName?.name === "const";
}

/** What `as` and `satisfies` wrap, and whether one of the wrappers is `as const`. */
function unwrapAssertions(node, constant = false) {
  return node?.type === "TSAsExpression" || node?.type === "TSSatisfiesExpression"
    ? unwrapAssertions(node.expression, constant || isConstAssertion(node))
    : { value: node, constant };
}

/**
 * `const SIZES = { a: 1 }` is typed `{ a: number }`, which anything that reaches it may write to,
 * under whatever name and through whatever call. `as const` or a type that stops writes makes the
 * type checker refuse every such write, so no alias has to be followed.
 */
function isWritableConstant({ id, init }, ownTypes, writable) {
  const { value, constant } = unwrapAssertions(init);
  const annotation = id.typeAnnotation?.typeAnnotation;
  if (annotation && isWritableType(annotation, writable.types)) {
    return true;
  }
  if (makesCollection(value)) {
    return !stopsWrites(annotation, ownTypes, writable);
  }
  if (!LITERALS.has(value?.type)) {
    return holdsState(value, writable.makers);
  }
  return (
    holdsState(value, writable.makers) || !(constant || stopsWrites(annotation, ownTypes, writable))
  );
}

/**
 * State at the top of a module is reached by importing it, as a global is by naming it, so a
 * handler that keeps some there depends on more than the environment it is run with. A runner
 * holds no state and is run at one it is given (Ahman & Bauer, Runners in Action, ESOP 2020, 3.2).
 */
export function moduleState(program, writable) {
  const declarations = program.body
    .map((statement) => statement.declaration ?? statement)
    .filter((statement) => statement.type === "VariableDeclaration" && !statement.declare);
  const ownTypes = ownTypeNames(program);
  const stateful = declarations.flatMap((statement) =>
    statement.declarations
      .filter(
        (declarator) =>
          statement.kind !== "const" || isWritableConstant(declarator, ownTypes, writable),
      )
      .map((declarator) => `${statement.kind} ${declarator.id.name ?? "{…}"}`),
  );
  return [
    ...stateful,
    ...writesThroughModuleNames(program),
    ...handsModuleValuesToWriters(program, writable.writers),
  ];
}

/**
 * `ensureVocab(SHARED, env)`: the type checker lets a value with readonly properties be taken as
 * one with writable ones (TypeScript Handbook, Object Types, "readonly Properties"), so a function
 * that writes through a parameter would write to what the module holds.
 */
function handsModuleValuesToWriters(program, writers) {
  const byArgument = new Map(collectBindingUses(program).map((use) => [unwrapExpr(use.node), use]));
  const handed = [];
  walkAst(program, (node) => {
    const positions = node.type === "CallExpression" ? writers.get(node.callee?.name) : undefined;
    for (const at of positions ?? []) {
      const use = byArgument.get(unwrapExpr(node.arguments[at]));
      if (use && use.role !== "call" && isModuleLevel(originOf(use.binding))) {
        handed.push(`hand ${originOf(use.binding).name} to ${node.callee.name}`);
      }
    }
  });
  return handed;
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
  const writable = collectWritable(parsedFiles);
  for (const { rel, program } of parsedFiles) {
    const violations = [
      ...(grants.get(rel) ?? []).map(
        (kind) =>
          `effect/purity.toml: "${kind}" is ambient authority, which "${rel}" may not be granted; hand it in from an entrypoint`,
      ),
      ...moduleState(program, writable).map(
        (binding) =>
          `${rel}: "${binding}" makes state at the top of a module, which any importer reaches; take the state from the environment, or make a constant one the type checker keeps from being written to ("as const", a readonly type)`,
      ),
    ].map((message) => ({ kind: "ambient authority", message }));
    reportWithExceptions(rel, violations, errors);
  }
  return errors;
}
