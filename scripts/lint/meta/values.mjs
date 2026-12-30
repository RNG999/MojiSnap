import { execFile } from "node:child_process";
import fs from "node:fs";
import { registerHooks } from "node:module";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseSync } from "oxc-parser";
import { findHiddenAllowances, findUnneededAllowances, listMutants } from "../shared/mutants.mjs";
import { parseSourceFiles, parseTestFiles, walkAst } from "../shared/ast.mjs";
import { listAllowances } from "../shared/config.mjs";
import { LINT_DIR, ROOT_DIR, SRC_DIR, walkFiles } from "../shared/files.mjs";

const SELF_PATH = fileURLToPath(import.meta.url);
const LINT_URL = pathToFileURL(LINT_DIR).href;
const INDEX_PATH = path.join(LINT_DIR, "index.mjs");
const JUDGED_PATH = SELF_PATH.replace(/\.mjs$/u, ".toml");
const JUDGED_REL = path.relative(ROOT_DIR, JUDGED_PATH);
/** The reader of the .toml files: its text decides how allowances are written, not what is allowed. */
const CONFIG_MODULE = "shared/config.mjs";
const UNJUDGED_MODULES = new Set([CONFIG_MODULE]);
/**
 * The .toml grammar under every rule. Loading all rules once per mutant of it does not fit in
 * memory, and no value of a grammar is an allowance, so only its own test file judges it.
 */
const SELF_TESTED_MODULES = new Set(["shared/toml.mjs"]);
const MODULE_TIMEOUT_MS = 60_000;
const GENERATION_RE = /\?g=\d+$/u;
const SHIM_URL = pathToFileURL(path.join(LINT_DIR, "shared/vitest/shim.mjs")).href;

function parseModule(file) {
  return parseSync(file, fs.readFileSync(file, "utf8")).program;
}

const importsByModule = new Map();

/** The lint modules a module imports. Asked for every test file of every rule, so it is kept. */
function importsOf(module) {
  const known = importsByModule.get(module);
  if (known) {
    return known;
  }
  const dir = path.dirname(module);
  const imports = parseModule(path.join(LINT_DIR, module))
    .body.filter((s) => s.type === "ImportDeclaration" && s.source.value.startsWith("."))
    .map((s) => path.posix.normalize(path.posix.join(dir, s.source.value)));
  importsByModule.set(module, imports);
  return imports;
}

function dependenciesOf(module, seen = new Set()) {
  for (const imported of importsOf(module)) {
    if (!seen.has(imported)) {
      seen.add(imported);
      dependenciesOf(imported, seen);
    }
  }
  return seen;
}

/** The rules index.mjs runs, with the arguments it passes: meta checks judge the lint itself. */
function registeredRules() {
  const moduleOf = new Map();
  const rules = new Map();
  walkAst(parseModule(INDEX_PATH), (node) => {
    if (node.type === "ImportDeclaration") {
      node.specifiers.forEach((s) => moduleOf.set(s.local.name, node.source.value));
    }
    const call = node.type === "SpreadElement" ? node.argument : undefined;
    const module = moduleOf.get(call?.callee?.name)?.replace("./", "");
    if (module && !module.startsWith("meta/")) {
      const calls = rules.get(module) ?? [];
      const args = call.arguments.map((argument) => argument.name);
      rules.set(module, [...calls, { name: call.callee.name, args }]);
    }
  });
  return rules;
}

/** Each module to judge, with the rules its text can affect: itself, or every rule importing it. */
function modulesToJudge(rules) {
  const users = new Map([...rules.keys()].map((rule) => [rule, [rule]]));
  for (const rule of rules.keys()) {
    for (const dependency of dependenciesOf(rule)) {
      if (!UNJUDGED_MODULES.has(dependency)) {
        users.set(dependency, [...(users.get(dependency) ?? []), rule]);
      }
    }
  }
  for (const module of SELF_TESTED_MODULES) {
    users.set(module, []);
  }
  return users;
}

/** The lint tests that exercise `target`, directly or through a rule that imports it. */
function testsOf(target) {
  if (SELF_TESTED_MODULES.has(target)) {
    return [target.replace(/\.mjs$/u, ".test.mjs")];
  }
  return walkFiles(LINT_DIR)
    .map((full) => path.relative(LINT_DIR, full))
    .filter((module) => module.endsWith(".test.mjs") && dependenciesOf(module).has(target));
}

/** Whether some lint test fails in this generation: the only thing that guards a ban. */
async function failsATest(load, testModules, generation) {
  try {
    await Promise.all(testModules.map((module) => load(module, generation)));
    const { takeTests } = await load("shared/vitest/shim.mjs", generation);
    for (const { body } of takeTests()) {
      await body();
    }
    return false;
  } catch {
    return true;
  }
}

/**
 * Generation N of the lint modules is the real code with mutant N in place of `target`. A module
 * is loaded once per URL, so each generation carries its number in the URL of everything it loads.
 */
function loadGenerations(target, mutants) {
  const targetUrl = pathToFileURL(path.join(LINT_DIR, target)).href;
  registerHooks({
    resolve(specifier, context, nextResolve) {
      const [generation] = GENERATION_RE.exec(context.parentURL ?? "") ?? [];
      // A replayed test collects its cases through the shim; the shim itself uses the real vitest.
      const isReplayedTest = generation && !context.parentURL.startsWith(SHIM_URL);
      const found =
        specifier === "vitest" && isReplayedTest
          ? { url: SHIM_URL, shortCircuit: true }
          : nextResolve(specifier, context);
      const isLintModule = found.url.startsWith(LINT_URL) && !GENERATION_RE.test(found.url);
      return generation && isLintModule ? { ...found, url: found.url + generation } : found;
    },
    load(url, context, nextLoad) {
      const generation = Number(url.split("?g=")[1] ?? 0);
      return url.startsWith(`${targetUrl}?`) && generation > 0
        ? { format: "module", source: mutants[generation - 1].code, shortCircuit: true }
        : nextLoad(url, context);
    },
  });
  return (module, generation) =>
    import(`${pathToFileURL(path.join(LINT_DIR, module)).href}?g=${generation}`);
}

async function judgeModule(target, users, rules) {
  const allFiles = walkFiles(SRC_DIR);
  const inputs = {
    allFiles,
    parsedFiles: parseSourceFiles(allFiles),
    parsedTestFiles: parseTestFiles(allFiles),
  };
  const file = path.join(LINT_DIR, target);
  const rel = path.relative(ROOT_DIR, file);
  const mutants = listMutants(rel, fs.readFileSync(file, "utf8"));
  const load = loadGenerations(target, mutants);
  const runnerOf = async (generation) => {
    const loaded = await Promise.all(users.map((rule) => load(rule, generation)));
    return () =>
      users.flatMap((rule, index) =>
        rules
          .get(rule)
          .flatMap(({ name, args }) => loaded[index][name](...args.map((arg) => inputs[arg]))),
      );
  };
  const run = await runnerOf(0);
  const { withoutAllowance } = await load(CONFIG_MODULE, 0);
  const configPath = file.replace(/\.mjs$/u, ".toml");
  const configRel = path.relative(ROOT_DIR, configPath);
  const allowances =
    rules.has(target) && fs.existsSync(configPath) ? listAllowances(configPath) : [];
  const { hidden, crashed } = await findHiddenAllowances(mutants, run, (mutant) =>
    runnerOf(mutants.indexOf(mutant) + 1),
  );
  const testModules = testsOf(target);
  if (await failsATest(load, testModules, 0)) {
    throw new Error(`${target}: its lint tests fail before any mutation`);
  }
  const unguarded = [];
  for (const mutant of mutants.filter((m) => !hidden.includes(m) && !crashed.includes(m))) {
    if (!(await failsATest(load, testModules, mutants.indexOf(mutant) + 1))) {
      unguarded.push(mutant);
    }
  }
  return {
    errors: findUnneededAllowances(allowances, run, withoutAllowance).map(
      ({ value }) => `${configRel}: [[allow]] "${value}" is not needed; remove it`,
    ),
    // A mutant that makes the lint throw proves nothing either way, so it needs a verdict too.
    hidden: [
      ...[...hidden, ...crashed].map(({ line, source, label }) => ({
        id: `${target}: ${label}`,
        message: `${rel}:${line}: ${source} may be an allowance; move it to an [[allow]] entry of a rule's .toml, or record why it is not one in ${JUDGED_REL}`,
      })),
      ...unguarded.map(({ line, source, label }) => ({
        id: `${target}: ${label}`,
        message: `${rel}:${line}: ${source} is not guarded: no code in src needs it and no lint test fails without it; add a test, remove it, or record why in ${JUDGED_REL}`,
      })),
    ],
  };
}

/** One process per module: a mutant that never terminates costs one module, not the whole run. */
function judgeInChild(module) {
  return new Promise((resolve) => {
    execFile(
      process.execPath,
      [SELF_PATH, module],
      { timeout: MODULE_TIMEOUT_MS, maxBuffer: 64 * 1024 * 1024 },
      (error, stdout, stderr) => {
        const cause =
          stderr
            .trim()
            .split("\n")
            .findLast((line) => line.includes("Error")) ?? error?.message;
        const failure = `${module}: allowances could not be judged (${cause})`;
        resolve(error ? { hidden: [], errors: [failure] } : JSON.parse(stdout));
      },
    );
  });
}

async function judgeAll(modules) {
  const queue = [...modules];
  const results = [];
  const worker = async () => {
    for (let module = queue.shift(); module; module = queue.shift()) {
      results.push(await judgeInChild(module));
    }
  };
  const workers = Math.max(1, Math.floor(os.availableParallelism() / 2));
  await Promise.all(Array.from({ length: workers }, worker));
  return results;
}

/**
 * Every value a rule or shared module matches on must be accounted for. Removing it either adds
 * violations in src (an allowance: it belongs in a .toml, where an unneeded one is an error) or
 * fails a lint test (a ban or requirement). A value that does neither is an error.
 */
export async function checkRuleValues() {
  const results = await judgeAll(modulesToJudge(registeredRules()).keys());
  const hidden = results.flatMap((r) => r.hidden);
  const judged = listAllowances(JUDGED_PATH).map(({ value }) => value);
  const found = new Set(hidden.map(({ id }) => id));
  return [
    ...results.flatMap((r) => r.errors),
    ...hidden.filter(({ id }) => !judged.includes(id)).map(({ message }) => message),
    ...judged
      .filter((id) => !found.has(id))
      .map((id) => `${JUDGED_REL}: "${id}" is no longer reported; remove it`),
  ].toSorted();
}

if (process.argv[1] === SELF_PATH) {
  const rules = registeredRules();
  const [, , target] = process.argv;
  console.log(JSON.stringify(await judgeModule(target, modulesToJudge(rules).get(target), rules)));
}
