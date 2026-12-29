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

function parseArrayItems(inner, filePath, lineNo) {
  const trimmed = inner.trim();
  if (!trimmed) {
    return [];
  }
  return trimmed
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean)
    .map((item) => parseStringLiteral(item, filePath, lineNo));
}

function resolveSectionHeader(root, trimmed) {
  const arrayTableMatch = /^\[\[([a-z][a-z0-9_]*)\]\]$/u.exec(trimmed);
  if (arrayTableMatch) {
    const key = arrayTableMatch[1];
    if (!Array.isArray(root[key])) {
      root[key] = [];
    }
    const entry = {};
    root[key].push(entry);
    return entry;
  }
  const tableMatch = /^\[([a-z][a-z0-9_]*)\]$/u.exec(trimmed);
  if (tableMatch) {
    const key = tableMatch[1];
    if (!root[key] || Array.isArray(root[key])) {
      root[key] = {};
    }
    return root[key];
  }
  return undefined;
}

function readMultilineArray(lines, startIndex, initialRest, filePath) {
  let buf = initialRest;
  let i = startIndex;
  while (!buf.includes("]") && i + 1 < lines.length) {
    i += 1;
    buf += `\n${stripComment(lines[i]).trim()}`;
  }
  const endIdx = buf.indexOf("]");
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

    const nextSection = resolveSectionHeader(root, trimmed);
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

export function loadRuleConfig(moduleUrl) {
  const scriptPath = fileURLToPath(moduleUrl);
  const configPath = scriptPath.replace(/\.mjs$/u, ".toml");
  const text = fs.readFileSync(configPath, "utf8");
  return parseToml(text, configPath);
}

export function createExceptionFilter(moduleUrl) {
  const scriptPath = fileURLToPath(moduleUrl);
  const configPath = scriptPath.replace(/\.mjs$/u, ".toml");
  const configRel = path.relative(ROOT_DIR, configPath);
  const paths = new Set(
    parseToml(fs.readFileSync(configPath, "utf8"), configPath).exceptions?.paths ?? [],
  );

  return function report(rel, fileErrors, errors) {
    if (paths.has(rel)) {
      if (fileErrors.length === 0) {
        errors.push(`${configRel}: stale exception "${rel}" has no violations; remove it`);
      }
      return;
    }
    errors.push(...fileErrors);
  };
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
