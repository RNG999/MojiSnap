import fs from "node:fs";
import path from "node:path";
import { parseSync } from "oxc-parser";
import { walkAst } from "../shared/ast.mjs";
import { LINT_DIR, ROOT_DIR, walkFiles } from "../shared/files.mjs";

const INDEX_REL = "scripts/lint/index.mjs";
const SHARED_DIR = "scripts/lint/shared/";
const CHECK_NAME_RE = /^check[A-Z]/u;

/** A module of the lint that must export a check: everything but the index, shared code and tests. */
export function isRuleModule(rel) {
  return (
    rel.endsWith(".mjs") &&
    !rel.endsWith(".test.mjs") &&
    rel !== INDEX_REL &&
    !rel.startsWith(SHARED_DIR)
  );
}

function parse(rel, code) {
  return parseSync(rel, code, { sourceType: "module" }).program;
}

function declaredFunctions(statement) {
  const decl = statement.type === "ExportNamedDeclaration" ? statement.declaration : statement;
  if (decl?.type === "FunctionDeclaration") {
    return [[decl.id.name, decl.body]];
  }
  if (decl?.type === "VariableDeclaration") {
    return decl.declarations
      .filter((d) => d.id.type === "Identifier")
      .map((d) => [d.id.name, d.init]);
  }
  return [];
}

function exportedChecks(program) {
  return program.body
    .filter((s) => s.type === "ExportNamedDeclaration")
    .flatMap((s) => [
      ...declaredFunctions(s).map(([name]) => name),
      ...s.specifiers.map((spec) => spec.exported.name ?? spec.exported.value),
    ])
    .filter((name) => CHECK_NAME_RE.test(name));
}

function calledNames(node) {
  const names = [];
  walkAst(node, (n) => {
    if (n.type === "CallExpression" && n.callee.type === "Identifier") {
      names.push(n.callee.name);
    }
  });
  return names;
}

/** Functions of a module that actually run when `roots` are called. */
function reachableFunctions(program, roots) {
  const bodies = new Map(program.body.flatMap(declaredFunctions));
  const reached = new Set();
  const queue = [...roots];
  while (queue.length > 0) {
    const name = queue.pop();
    if (!reached.has(name) && bodies.has(name)) {
      reached.add(name);
      queue.push(...calledNames(bodies.get(name)));
    }
  }
  return reached;
}

/** `checkX(…)` or `(await checkX(…))`. */
function spreadCall(element) {
  const inner = (node) =>
    node?.type === "ParenthesizedExpression" ? inner(node.expression) : (node?.argument ?? node);
  const argument = element?.type === "SpreadElement" ? element.argument : undefined;
  const call = argument?.type === "CallExpression" ? argument : inner(inner(argument));
  return call?.type === "CallExpression" ? call : undefined;
}

/** Every `...checkX(a, b)` in the `errors` array of index.mjs, with the module checkX comes from. */
export function listRegisteredCalls(indexProgram) {
  const sourceOf = new Map();
  for (const statement of indexProgram.body.filter((s) => s.type === "ImportDeclaration")) {
    const module = path.posix.join(path.posix.dirname(INDEX_REL), statement.source.value);
    for (const specifier of statement.specifiers.filter((s) => s.type === "ImportSpecifier")) {
      sourceOf.set(specifier.local.name, { module, name: specifier.imported.name });
    }
  }
  const init = indexProgram.body
    .flatMap(declaredFunctions)
    .find(([name]) => name === "errors")?.[1];
  const elements = init?.type === "ArrayExpression" ? init.elements : [];
  return elements.flatMap((element) => {
    const call = spreadCall(element);
    const source = sourceOf.get(call?.callee.name);
    return source ? [{ ...source, args: call.arguments.map((argument) => argument.name) }] : [];
  });
}

function registeredChecks(indexProgram) {
  const byModule = new Map();
  for (const { module, name } of listRegisteredCalls(indexProgram)) {
    byModule.set(module, [...(byModule.get(module) ?? []), name]);
  }
  return byModule;
}

export function checkRegistrationSources(modules, indexCode) {
  const errors = [];
  const registered = registeredChecks(parse(INDEX_REL, indexCode));
  for (const { rel, code } of modules) {
    const program = parse(rel, code);
    const checks = exportedChecks(program);
    if (checks.length === 0) {
      errors.push(`${rel}: rule module exports no check* function (move helpers to shared/)`);
    }
    const running = reachableFunctions(program, registered.get(rel) ?? []);
    for (const name of checks) {
      if (!running.has(name) && !(registered.get(rel) ?? []).includes(name)) {
        errors.push(`${rel}: ${name}() never runs (spread it into "errors" in ${INDEX_REL})`);
      }
    }
  }
  return errors;
}

export function checkRuleRegistration() {
  const modules = walkFiles(LINT_DIR)
    .map((full) => ({ full, rel: path.relative(ROOT_DIR, full) }))
    .filter(({ rel }) => isRuleModule(rel))
    .map(({ full, rel }) => ({ rel, code: fs.readFileSync(full, "utf8") }));
  return checkRegistrationSources(modules, fs.readFileSync(path.join(ROOT_DIR, INDEX_REL), "utf8"));
}
