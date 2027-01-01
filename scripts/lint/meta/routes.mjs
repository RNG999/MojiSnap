import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { transformWithOxc } from "vite";
import { checkNoTypeCasts } from "../algebra/casts.mjs";
import { checkImmutability } from "../algebra/immutability.mjs";
import { checkNoThrow } from "../algebra/throw.mjs";
import { checkCallableDiscovery } from "../effect/callable.mjs";
import { checkEffectPurity } from "../effect/purity.mjs";
import { parseModule } from "../shared/ast.mjs";
import { FEATURES_DIR, ROOT_DIR } from "../shared/files.mjs";

const TABLE_REL = "scripts/lint/proofs/routes.json";
const WORK_DIR = path.join(ROOT_DIR, "node_modules/.cache/routes");
/** No such file: the ways are judged as if they were written in a model of some feature. */
const PURE_LAYER_FILE = `${FEATURES_DIR}route/model/route.ts`;
const TYPE_ERROR_RE = /(route\d+\.ts)\(\d+,\d+\): error (TS\d+)/gu;
const OXLINT_ERROR_RE = /(route\d+\.ts):\d+:\d+:.*\[\w+\/(.+)\]$/gmu;
const STOPPERS = ["types", "lint", "oxlint"];
const RULES = {
  "algebra/casts": checkNoTypeCasts,
  "algebra/immutability": checkImmutability,
  "algebra/throw": checkNoThrow,
  "effect/callable": checkCallableDiscovery,
  "effect/purity": checkEffectPurity,
};

const moduleOf = ({ setup = "", code }) =>
  `type Shot = { readonly width: number };\n${setup}\nexport const route = ${code};\n`;
const fileOf = (index) => `route${index}.ts`;

export function rulesReporting(route) {
  const parsed = [parseModule(PURE_LAYER_FILE, moduleOf(route))];
  return Object.keys(RULES).filter((rule) => RULES[rule](parsed).length > 0);
}

function outputOf(command, args) {
  try {
    return execFileSync(command, args, { cwd: ROOT_DIR, encoding: "utf8" });
  } catch (error) {
    return error.stdout;
  }
}

function reportedFor(output, file, pattern) {
  const found = [...output.matchAll(pattern)].filter((match) => match[1] === file);
  return [...new Set(found.map((match) => match[2]))].toSorted();
}

/** What the type checker and oxlint, as the project configures them, say of each way. */
function toolsReporting(routes) {
  fs.rmSync(WORK_DIR, { recursive: true, force: true });
  fs.mkdirSync(WORK_DIR, { recursive: true });
  routes.forEach((route, index) => {
    fs.writeFileSync(path.join(WORK_DIR, fileOf(index)), moduleOf(route));
  });
  fs.writeFileSync(
    path.join(WORK_DIR, "tsconfig.json"),
    JSON.stringify({ extends: path.join(ROOT_DIR, "tsconfig.core.json"), include: ["*.ts"] }),
  );
  const typeErrors = outputOf("pnpm", ["exec", "tsc", "--noEmit", "-p", WORK_DIR]);
  const oxlintErrors = outputOf("pnpm", ["exec", "oxlint", "--no-ignore", "-f", "unix", WORK_DIR]);
  fs.rmSync(WORK_DIR, { recursive: true, force: true });
  return routes.map((_route, index) => ({
    types: reportedFor(typeErrors, fileOf(index), TYPE_ERROR_RE),
    oxlint: reportedFor(oxlintErrors, fileOf(index), OXLINT_ERROR_RE),
  }));
}

/** A value that is data by its type, with functions where the type does not say. */
function hiddenFunctions(ran, extra) {
  const mark = (name, answer) => () => {
    ran.push(name);
    return answer;
  };
  const shot = {
    get width() {
      return mark("getter", 1)();
    },
    go: mark("go", 1),
    toString: mark("toString", "shot"),
    toJSON: mark("toJSON", 1),
  };
  if (!Object.hasOwn(shot, extra)) {
    Reflect.set(shot, extra, (settle) => settle(mark(extra, 1)()));
  }
  return shot;
}

/** The hidden functions that the way runs, once its types are erased. */
export async function functionsRunBy({ setup = "", code, runs }) {
  const ran = [];
  const erased = await transformWithOxc(`(() => { ${setup}\n return (${code}); })()`, "route.ts");
  try {
    await vm.runInThisContext(erased.code)(hiddenFunctions(ran, runs));
  } catch {
    return ran;
  }
  return ran;
}

/**
 * Each way for a pure layer to run a function that sits in a value it was handed as data must be
 * stopped by exactly what the table says, must be marked open when nothing stops it, and must
 * reach the function when it is run.
 */
export function checkRouteTable(routes, observed) {
  return routes.flatMap((route, index) => {
    const errors = STOPPERS.filter(
      (stopper) => (route[stopper] ?? []).join() !== observed[index][stopper].join(),
    ).map(
      (stopper) =>
        `${TABLE_REL}: ${route.code}: ${stopper} is [${route[stopper] ?? []}] in the table, but [${observed[index][stopper]}] is reported`,
    );
    const isStopped = STOPPERS.some((stopper) => observed[index][stopper].length > 0);
    if (isStopped === (route.open ?? false)) {
      errors.push(
        isStopped
          ? `${TABLE_REL}: ${route.code}: is marked open, but it is stopped; remove "open"`
          : `${TABLE_REL}: ${route.code}: nothing stops it; stop it, or mark it "open": true`,
      );
    }
    if (!observed[index].ran.includes(route.runs)) {
      errors.push(
        `${TABLE_REL}: ${route.code}: does not run ${route.runs} (ran [${observed[index].ran}]), so it is no way to a hidden function`,
      );
    }
    return errors;
  });
}

export async function checkRoutes() {
  const routes = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, TABLE_REL), "utf8"));
  const tools = toolsReporting(routes);
  const ran = await Promise.all(routes.map(functionsRunBy));
  return checkRouteTable(
    routes,
    routes.map((route, index) => ({
      ...tools[index],
      lint: rulesReporting(route),
      ran: ran[index],
    })),
  );
}
