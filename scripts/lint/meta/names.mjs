import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseSync, visitorKeys } from "oxc-parser";
import { violationKind } from "../shared/mutants.mjs";
import { walkAst } from "../shared/ast.mjs";
import { listAllowances } from "../shared/config.mjs";
import { LINT_DIR, ROOT_DIR, walkFiles } from "../shared/files.mjs";
import { isRuleScript } from "./rules.mjs";

const NAME_RE = /^[A-Za-z_$][\w$]*$/u;
const SRC_PATH_RE = /^src\//u;
const KEYWORDS =
  "as async await break case catch class const continue debugger default delete do else enum export extends false finally for from function get if implements import in instanceof interface let new null of package private protected public readonly return satisfies set static super switch this throw true try type typeof undefined var void while with yield";
const TYPING_PACKAGES = ["@types/chrome", "@types/react", "@types/react-dom"];
const CONFIG_PATH = fileURLToPath(import.meta.url).replace(/\.mjs$/u, ".toml");
const CONFIG_REL = path.relative(ROOT_DIR, CONFIG_PATH);

/** Every identifier, property name and string that appears in a program. */
function addWords(words, program) {
  walkAst(program, (node) => {
    const text = node.type === "TemplateElement" ? node.value.cooked : (node.name ?? node.value);
    if (typeof text === "string") {
      words.add(text);
    }
  });
}

function packageDir(require, name) {
  return path.dirname(require.resolve(`${name}/package.json`));
}

/** TypeScript ships its lib.*.d.ts in one per-platform package; use whichever is installed. */
function typescriptLibDir(require) {
  const dir = packageDir(require, "typescript");
  const fromTypescript = createRequire(path.join(dir, "package.json"));
  const platforms = Object.keys(fromTypescript("./package.json").optionalDependencies ?? {});
  const libDirs = [dir, ...platforms.flatMap((name) => tryPackageDir(fromTypescript, name))]
    .map((candidate) => path.join(candidate, "lib"))
    .filter((lib) => fs.existsSync(path.join(lib, "lib.dom.d.ts")));
  if (libDirs.length === 0) {
    throw new Error("meta/names: cannot find TypeScript's lib.dom.d.ts");
  }
  return libDirs[0];
}

function tryPackageDir(require, name) {
  try {
    return [packageDir(require, name)];
  } catch {
    return [];
  }
}

/** Names the platform defines: JavaScript syntax, the AST vocabulary, and the typings in use. */
function collectPlatformWords() {
  const require = createRequire(path.join(ROOT_DIR, "package.json"));
  const words = new Set([
    ...KEYWORDS.split(" "),
    ...Object.keys(visitorKeys),
    ...Object.values(visitorKeys).flat(),
  ]);
  const dirs = [
    typescriptLibDir(require),
    ...TYPING_PACKAGES.map((name) => packageDir(require, name)),
  ];
  for (const file of dirs.flatMap((dir) => walkFiles(dir))) {
    if (file.endsWith(".d.ts")) {
      addWords(words, parseSync(file, fs.readFileSync(file, "utf8")).program);
    }
  }
  return words;
}

function collectProjectWords(parsed, allFiles) {
  const words = new Set(allFiles.flatMap((full) => path.relative(ROOT_DIR, full).split("/")));
  for (const { program } of parsed) {
    addWords(words, program);
  }
  return words;
}

/** String literals of a script, minus import sources and the kinds it gives its violations. */
function stringLiterals(rel, code) {
  const { program } = parseSync(rel, code, { sourceType: "module" });
  const skipped = new Set();
  walkAst(program, (node) => {
    if (node.type === "ImportDeclaration" || node.type === "ImportExpression") {
      skipped.add(node.source);
    }
    const kind = violationKind(node);
    if (kind) {
      walkAst(kind, (inner) => skipped.add(inner));
    }
  });
  const literals = [];
  walkAst(program, (node) => {
    if (node.type === "Literal" && typeof node.value === "string" && !skipped.has(node)) {
      literals.push({ value: node.value, line: code.slice(0, node.start).split("\n").length });
    }
  });
  return literals;
}

/** A rule that bans or requires a name nobody defines checks nothing, so every name must exist. */
export function findUnknownNames(rel, code, isKnown) {
  return stringLiterals(rel, code).filter(({ value }) => NAME_RE.test(value) && !isKnown(value));
}

export function findMissingPaths(rel, code, exists) {
  return stringLiterals(rel, code).filter(({ value }) => SRC_PATH_RE.test(value) && !exists(value));
}

function checkDeclared(declared, used, isKnown) {
  return declared.flatMap((name) => {
    if (isKnown(name)) {
      return [`${CONFIG_REL}: "${name}" is now a known name; remove it`];
    }
    return used.has(name) ? [] : [`${CONFIG_REL}: "${name}" is not used by any rule; remove it`];
  });
}

export function checkRuleNames(parsedFiles, parsedTestFiles, allFiles) {
  const project = collectProjectWords([...parsedFiles, ...parsedTestFiles], allFiles);
  const platform = collectPlatformWords();
  const isKnown = (name) => project.has(name) || platform.has(name);
  const declared = listAllowances(CONFIG_PATH).map(({ value }) => value);
  const used = new Set();
  const errors = [];
  for (const full of walkFiles(LINT_DIR)) {
    const rel = path.relative(ROOT_DIR, full);
    if (!rel.endsWith(".mjs") || rel.endsWith(".test.mjs")) {
      continue;
    }
    const code = fs.readFileSync(full, "utf8");
    for (const { value, line } of findMissingPaths(rel, code, (target) =>
      fs.existsSync(path.join(ROOT_DIR, target)),
    )) {
      errors.push(`${rel}:${line}: path "${value}" does not exist (renamed or removed?)`);
    }
    for (const { value, line } of isRuleScript(rel) ? findUnknownNames(rel, code, isKnown) : []) {
      used.add(value);
      if (!declared.includes(value)) {
        errors.push(
          `${rel}:${line}: "${value}" is not a name in src, JavaScript or the typings (renamed or removed?); fix it or declare it in ${CONFIG_REL}`,
        );
      }
    }
  }
  return [...errors, ...checkDeclared(declared, used, isKnown)];
}
