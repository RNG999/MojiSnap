import fs from "node:fs";
import path from "node:path";
import { LINT_DIR, ROOT_DIR, walkFiles } from "../shared/files.mjs";
import { isRuleModule } from "./registration.mjs";

const PROOFS_REL = "scripts/lint/proofs/";
const BUILD_DIR = ".lake/";
const PACKAGE_FILE = "lakefile.lean";
const TOOLCHAIN_FILE = "lean-toolchain";
const TOOLS_FILE = "mise.toml";
const TOOLCHAIN_RE = /^leanprover\/lean4:v(\S+)\s*$/u;
const TOOL_RE = /^lean = "(.+)"$/mu;
const AXIOMS_MODULE = "AxiomsUsed";
const REQUIRED_ARGS = ["-Dlinter.all=true", "-DwarningAsError=true"];
const THEOREM_RE = /^\s*theorem\s+(\S+)/gmu;
const AXIOMS_RE = /^(#guard_msgs in\n)?#print axioms (\S+)$/gmu;
const LIBRARY_RE = /^(@\[default_target\]\n)?lean_lib (\S+)(?: where\n((?:[ \t]+.*\n?)*))?/gmu;
const IMPORT_RE = /^import (\S+)$/gmu;
const RULE_RE = /(?<![\w/.])([a-z]+)\/([a-z]+)(?![\w/.])/gu;
const SWITCH_RE = /^\s*set_option\b/mu;
const STATEMENT_RE = /^theorem\s+(\S+)([^]*?):=/gmu;
const HYPOTHESIS_RE = /\((\w+) :/gu;
const GROUNDED_RE =
  /each assumption of `(?:\w+\.)*(\w+)` true of the code:\n((?:\n|\*.*\n|[ \t]+.*\n)*)/gu;
const BULLET_RE = /^\* `(\w+)`/gmu;
const PATH_RE = /(?<![\w/.-])((?:src|scripts)\/[\w/.-]*\w\.(?:tsx?|mjs|json|toml|lean))/gu;
const FUNCTION_OF_RE = /`(\w+)` of\s+(src\/[\w/.-]*\w\.tsx?)/gu;

const relTo = (dir, file) => path.relative(dir, file).split(path.sep).join("/");
const moduleOf = (rel) => rel.slice(0, -".lean".length).replaceAll("/", ".");

function axiomChecks(sources) {
  return sources.flatMap(({ code }) =>
    [...code.matchAll(AXIOMS_RE)].map(([, guard, name]) => ({ name, guarded: Boolean(guard) })),
  );
}

function checkTheoremsListed(sources) {
  const checks = axiomChecks(sources);
  const errors = checks
    .filter(({ guarded }) => !guarded)
    .map(
      ({ name }) =>
        `${PROOFS_REL}: "#print axioms ${name}" checks nothing by itself; put "#guard_msgs in" on the line above, with the expected axioms as its doc comment`,
    );
  for (const { rel, code } of sources) {
    for (const [, theorem] of code.matchAll(THEOREM_RE)) {
      const listed = checks.some(({ name }) => name === theorem || name.endsWith(`.${theorem}`));
      if (!listed) {
        errors.push(
          `${PROOFS_REL}${rel}: theorem ${theorem} is not in an ${AXIOMS_MODULE} module, so nothing says which axioms it may rest on`,
        );
      }
    }
  }
  return errors;
}

function librariesOf(packageCode) {
  return [...packageCode.matchAll(LIBRARY_RE)].map(([, byDefault, name, body = ""]) => ({
    name,
    byDefault: Boolean(byDefault),
    body,
  }));
}

function checkModulesBuilt(sources, libraries) {
  const built = new Set(libraries.filter(({ byDefault }) => byDefault).map(({ name }) => name));
  const imports = new Map(
    sources.map(({ rel, code }) => [
      moduleOf(rel),
      new Set([...code.matchAll(IMPORT_RE)].map(([, name]) => name)),
    ]),
  );
  return sources.flatMap(({ rel }) => {
    const name = moduleOf(rel);
    const [root] = name.split(".");
    if (name !== root) {
      return imports.get(root)?.has(name)
        ? []
        : [`${PROOFS_REL}${rel}: ${root}.lean does not import ${name}, so it is never checked`];
    }
    return built.has(root)
      ? []
      : [
          `${PROOFS_REL}${rel}: ${PACKAGE_FILE} does not build ${root} by default (@[default_target] lean_lib ${root}), so it is never checked`,
        ];
  });
}

function checkOptions(sources, libraries) {
  const errors = sources
    .filter(({ code }) => SWITCH_RE.test(code))
    .map(
      ({ rel }) =>
        `${PROOFS_REL}${rel}: set_option is forbidden in a proof (options are set once, in ${PACKAGE_FILE})`,
    );
  for (const library of libraries) {
    for (const arg of REQUIRED_ARGS.filter((required) => !library.body.includes(`"${required}"`))) {
      errors.push(
        `${PROOFS_REL}${PACKAGE_FILE}: library ${library.name} must pass ${arg} in moreLeanArgs`,
      );
    }
  }
  return errors;
}

function checkRulesExist(sources, rules) {
  const groups = new Set([...rules].map((rule) => rule.split("/")[0]));
  return sources.flatMap(({ rel, code }) =>
    [...code.matchAll(RULE_RE)]
      .filter(([rule, group]) => groups.has(group) && !rules.has(rule))
      .map(([rule]) => `${PROOFS_REL}${rel}: names the rule ${rule}, which does not exist`),
  );
}

/** The named hypotheses of each theorem: what its statement assumes. */
function hypothesesOf(sources) {
  return new Map(
    sources.flatMap(({ code }) =>
      [...code.matchAll(STATEMENT_RE)].map(([, theorem, statement]) => [
        theorem,
        [...statement.matchAll(HYPOTHESIS_RE)].map(([, name]) => name),
      ]),
    ),
  );
}

/**
 * Where a comment says what makes each assumption of a theorem true of the code, it must say
 * so of every named hypothesis of that theorem, and of nothing that is not one.
 */
function checkAssumptionsGrounded(sources) {
  const hypotheses = hypothesesOf(sources);
  return sources.flatMap(({ rel, code }) =>
    [...code.matchAll(GROUNDED_RE)].flatMap(([, theorem, list]) => {
      const owed = hypotheses.get(theorem);
      if (!owed) {
        return [`${PROOFS_REL}${rel}: grounds the assumptions of ${theorem}, which is no theorem`];
      }
      const grounded = [...list.matchAll(BULLET_RE)].map(([, name]) => name);
      return [
        ...owed
          .filter((name) => !grounded.includes(name))
          .map(
            (name) =>
              `${PROOFS_REL}${rel}: says nothing of what makes ${name}, an assumption of ${theorem}, true of the code`,
          ),
        ...grounded
          .filter((name) => !owed.includes(name))
          .map((name) => `${PROOFS_REL}${rel}: ${name} is not an assumption of ${theorem}`),
      ];
    }),
  );
}

function declaresFunction(code, name) {
  return new RegExp(`^(?:export )?(?:async )?function ${name}\\b`, "mu").test(code);
}

/** The files a proof names must exist, and so must a function it names as being of a file. */
function checkCodeNamed(sources, readSource) {
  return sources.flatMap(({ rel, code }) => [
    ...[...new Set([...code.matchAll(PATH_RE)].map(([, file]) => file))]
      .filter((file) => readSource(file) === undefined)
      .map((file) => `${PROOFS_REL}${rel}: names the file ${file}, which does not exist`),
    ...[...code.matchAll(FUNCTION_OF_RE)]
      .filter(([, name, file]) => !declaresFunction(readSource(file) ?? "", name))
      .map(
        ([, name, file]) =>
          `${PROOFS_REL}${rel}: names the function ${name} of ${file}, which that file does not declare`,
      ),
  ]);
}

export function checkToolchain(toolchain, tools) {
  const errors = [];
  if (!TOOLCHAIN_RE.test(toolchain)) {
    errors.push(
      `${PROOFS_REL}${TOOLCHAIN_FILE}: must be one line of the form leanprover/lean4:v<version>, which is what ${TOOLS_FILE} reads the version from`,
    );
  }
  const installed = TOOL_RE.exec(tools)?.[1];
  if (!installed?.includes(`read_file(path=config_root ~ '/${PROOFS_REL}${TOOLCHAIN_FILE}')`)) {
    errors.push(
      `${TOOLS_FILE}: the version of lean must be read from ${PROOFS_REL}${TOOLCHAIN_FILE}, so the proofs are built with the version they ask for (found ${installed ?? "no lean"})`,
    );
  }
  return errors;
}

export function checkProofSources(sources, packageCode, rules, readSource) {
  const libraries = librariesOf(packageCode);
  return [
    ...checkTheoremsListed(sources),
    ...checkModulesBuilt(sources, libraries),
    ...checkOptions(sources, libraries),
    ...checkRulesExist(sources, rules),
    ...checkAssumptionsGrounded(sources),
    ...checkCodeNamed(sources, readSource),
  ];
}

export function checkProofs() {
  const proofsDir = path.join(ROOT_DIR, PROOFS_REL);
  const sources = walkFiles(proofsDir)
    .map((file) => ({ file, rel: relTo(proofsDir, file) }))
    .filter(
      ({ rel }) => rel.endsWith(".lean") && !rel.startsWith(BUILD_DIR) && rel !== PACKAGE_FILE,
    )
    .map(({ file, rel }) => ({ rel, code: fs.readFileSync(file, "utf8") }));
  const packageCode = fs.readFileSync(path.join(proofsDir, PACKAGE_FILE), "utf8");
  const rules = new Set(
    walkFiles(LINT_DIR)
      .filter((file) => isRuleModule(relTo(ROOT_DIR, file)))
      .map((file) => relTo(LINT_DIR, file).slice(0, -".mjs".length)),
  );
  return [
    ...checkProofSources(sources, packageCode, rules, (rel) => {
      const full = path.join(ROOT_DIR, rel);
      return fs.existsSync(full) ? fs.readFileSync(full, "utf8") : undefined;
    }),
    ...checkToolchain(
      fs.readFileSync(path.join(proofsDir, TOOLCHAIN_FILE), "utf8"),
      fs.readFileSync(path.join(ROOT_DIR, TOOLS_FILE), "utf8"),
    ),
  ];
}
