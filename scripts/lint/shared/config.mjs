import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ROOT_DIR } from "./files.mjs";
import { parseToml } from "./toml.mjs";

function readRuleConfig(moduleUrl) {
  const configPath = fileURLToPath(moduleUrl).replace(/\.mjs$/u, ".toml");
  return {
    configPath,
    configRel: path.relative(ROOT_DIR, configPath),
    config: parseToml(fs.readFileSync(configPath, "utf8"), configPath),
  };
}

/**
 * `[[exceptions]]` lets the listed `files` commit the listed `what` kinds of violation, nothing
 * more. The rule reports `{ kind, message }`; a granted kind that no longer occurs is an error.
 */
export function createExceptionFilter(moduleUrl) {
  const { configRel, config } = readRuleConfig(moduleUrl);
  const { exceptions = [] } = config;
  const granted = new Map();
  for (const { files = [], what = [] } of exceptions) {
    for (const file of files) {
      granted.set(file, new Set([...(granted.get(file) ?? []), ...what]));
    }
  }
  return function report(rel, violations, errors) {
    const kinds = granted.get(rel) ?? new Set();
    const used = new Set(violations.map(({ kind }) => kind));
    errors.push(
      ...violations.filter(({ kind }) => !kinds.has(kind)).map(({ message }) => message),
      ...[...kinds]
        .filter((kind) => !used.has(kind))
        .map(
          (kind) =>
            `${configRel}: stale exception "${kind}" for "${rel}" has no violations; remove it`,
        ),
    );
  };
}

export function listExceptions(moduleUrl) {
  return readRuleConfig(moduleUrl).config.exceptions ?? [];
}

let withheld;

/**
 * Values the rule tolerates anywhere: every `what` of its sibling .toml's `[[allow]]` entries.
 * Rules must not embed them: `pnpm run lint:allowances` reports allowances found in a script
 * and unneeded ones in the .toml.
 */
export function loadAllow(moduleUrl) {
  const { configPath, config } = readRuleConfig(moduleUrl);
  const values = (config.allow ?? []).flatMap((entry) => entry.what ?? []);
  const active = () =>
    values.filter((value) => withheld?.configPath !== configPath || withheld.value !== value);
  return {
    has: (value) => active().includes(value),
    some: (predicate) => active().some(predicate),
  };
}

export function withoutAllowance(allowance, fn) {
  withheld = allowance;
  try {
    return fn();
  } finally {
    withheld = undefined;
  }
}

export function listAllowances(configPath) {
  const { allow = [] } = parseToml(fs.readFileSync(configPath, "utf8"), configPath);
  return allow.flatMap((entry) => (entry.what ?? []).map((value) => ({ configPath, value })));
}

export function findConfigFiles(dir, acc = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      findConfigFiles(full, acc);
    } else if (entry.name.endsWith(".toml")) {
      acc.push(full);
    }
  }
  return acc;
}
