import fs from "node:fs";
import path from "node:path";
import { parseSync } from "oxc-parser";
import { ANY_TEST_RE, ROOT_DIR } from "./files.mjs";

/** Every node type that is a function with parameters and a body. */
export const FUNCTION_NODES = new Set([
  "FunctionDeclaration",
  "FunctionExpression",
  "ArrowFunctionExpression",
]);

/** One parsed module, in the shape every rule takes. */
export function parseModule(rel, code) {
  const { program, comments } = parseSync(rel, code, { sourceType: "module" });
  return { rel, program, comments };
}

function isTypeScript(full) {
  return /\.(ts|tsx)$/u.test(full);
}

function isTest(full) {
  return ANY_TEST_RE.test(path.relative(ROOT_DIR, full));
}

function readModule(full) {
  return parseModule(path.relative(ROOT_DIR, full), fs.readFileSync(full, "utf8"));
}

/** Every module under src that is not a test: what the rules call `parsedFiles`. */
export function parseFiles(allFiles) {
  return allFiles.filter((full) => isTypeScript(full) && !isTest(full)).map(readModule);
}

/** Every test module under src: what the rules call `parsedTestFiles`. */
export function parseTestFiles(allFiles) {
  return allFiles.filter((full) => isTypeScript(full) && isTest(full)).map(readModule);
}

export function walkAst(node, visit) {
  if (!node || typeof node !== "object") {
    return;
  }
  if (Array.isArray(node)) {
    for (const item of node) {
      walkAst(item, visit);
    }
    return;
  }
  if (typeof node.type === "string") {
    visit(node);
  }
  // for…in, not Object.entries: this loop runs once per AST node and must not allocate.
  for (const key in node) {
    if (key === "type" || key === "start" || key === "end") {
      continue;
    }
    const value = node[key];
    if (value && typeof value === "object") {
      walkAst(value, visit);
    }
  }
}

const MODULE_BINDING_NODES = new Set(["ImportDeclaration", "ExportSpecifier"]);
const DECLARATION_NODES = new Set(["FunctionDeclaration", "ClassDeclaration"]);

/** A slot that holds a name and not a value: `a.name`, `{ name: … }`, `function name() {}`. */
function isNameSlot(parent, key) {
  if (key === "property" || key === "key") {
    return !parent.computed;
  }
  return key === "id" && DECLARATION_NODES.has(parent.type);
}

/**
 * Every identifier that reads a binding, wherever it stands: a call, an argument, the right side of
 * an alias. Import and export lists and the names of declarations and properties are not reads.
 */
export function collectReferences(program) {
  const references = [];
  const visit = (node, parent, key) => {
    if (typeof node?.type !== "string" || MODULE_BINDING_NODES.has(node.type)) {
      return;
    }
    if (node.type === "Identifier" && !isNameSlot(parent, key)) {
      references.push(node);
    }
    for (const [childKey, value] of Object.entries(node)) {
      for (const child of Array.isArray(value) ? value : [value]) {
        visit(child, node, childKey);
      }
    }
  };
  visit(program, undefined, undefined);
  return references;
}
