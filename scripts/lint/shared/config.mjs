import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ROOT_DIR } from "./files.mjs";

function stripComment(line) {
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"' && line[i - 1] !== "\\") {
      inQuotes = !inQuotes;
    } else if (ch === "#" && !inQuotes) {
      return line.slice(0, i);
    }
  }
  return line;
}

function parseStringLiteral(raw, filePath, lineNo) {
  const trimmed = raw.trim();
  if (trimmed.startsWith('"') && trimmed.endsWith('"')) {
    return JSON.parse(trimmed);
  }
  throw new Error(`${filePath}:${lineNo}: unsupported TOML value: ${trimmed}`);
}

const STRING_RE = /"(?:[^"\\]|\\.)*"/gu;

function parseArrayItems(inner, filePath, lineNo) {
  const rest = inner.replace(STRING_RE, "").replace(/[\s,]/gu, "");
  if (rest) {
    throw new Error(`${filePath}:${lineNo}: unsupported TOML value: ${rest}`);
  }
  return (inner.match(STRING_RE) ?? []).map((item) => JSON.parse(item));
}

/** Where the array ends: the first `]` that is not inside a string. */
function closingBracket(buf) {
  return buf.replace(STRING_RE, (text) => " ".repeat(text.length)).indexOf("]");
}

/** `[name]` opens a table; `[[name]]` appends one entry to an array of tables. */
function openSection(root, trimmed, where) {
  const [, isArray, key] = /^\[(\[)?([a-z][a-z0-9_]*)\]\]?$/u.exec(trimmed) ?? [];
  if (!key || trimmed.endsWith("]]") !== Boolean(isArray)) {
    return undefined;
  }
  const existing = root[key];
  if (existing !== undefined && Array.isArray(existing) !== Boolean(isArray)) {
    throw new Error(`${where}: [${key}] and [[${key}]] cannot be mixed`);
  }
  if (!isArray) {
    root[key] = existing ?? {};
    return root[key];
  }
  const entry = {};
  root[key] = [...(existing ?? []), entry];
  return entry;
}

function readMultilineArray(lines, startIndex, initialRest, filePath) {
  let buf = initialRest;
  let i = startIndex;
  while (closingBracket(buf) < 0 && i + 1 < lines.length) {
    i += 1;
    buf += `\n${stripComment(lines[i]).trim()}`;
  }
  const endIdx = closingBracket(buf);
  if (endIdx < 0) {
    throw new Error(`${filePath}:${startIndex + 1}: missing closing ']' in TOML array`);
  }
  const inner = buf.slice(1, endIdx);
  return { value: parseArrayItems(inner, filePath, startIndex + 1), nextIndex: i };
}

export function parseToml(text, filePath) {
  const root = {};
  let currentSection = root;
  const lines = text.replace(/\r\n/gu, "\n").split("\n");

  for (let i = 0; i < lines.length; i++) {
    const trimmed = stripComment(lines[i]).trim();
    if (!trimmed) {
      continue;
    }

    const nextSection = openSection(root, trimmed, `${filePath}:${i + 1}`);
    if (nextSection) {
      currentSection = nextSection;
      continue;
    }

    const kvMatch = /^([a-z][a-z0-9_]*)\s*=\s*(.+)$/u.exec(trimmed);
    if (!kvMatch) {
      throw new Error(`${filePath}:${i + 1}: invalid TOML line: ${trimmed}`);
    }
    const [, key, rawVal] = kvMatch;
    if (rawVal.startsWith("[")) {
      const { value, nextIndex } = readMultilineArray(lines, i, rawVal, filePath);
      currentSection[key] = value;
      i = nextIndex;
    } else {
      currentSection[key] = parseStringLiteral(rawVal, filePath, i + 1);
    }
  }

  return root;
}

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

/** Runs `fn` as if one allowance ({ configPath, value }) had been deleted from its .toml. */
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
