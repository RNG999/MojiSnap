import fs from "node:fs";
import path from "node:path";
import { parseSync } from "oxc-parser";
import { walkAst } from "../shared/ast.mjs";
import { findConfigFiles } from "../shared/config.mjs";
import { parseToml } from "../shared/toml.mjs";
import { ANY_TEST_RE, HANDLER_SEGMENTS, LINT_DIR, ROOT_DIR, walkFiles } from "../shared/files.mjs";
import { isRuleModule } from "./registration.mjs";

const INLINE_PATH_RE = /^src\//u;
const DIR_FILTER_REGEX_RE = /\\\/(?:model|lib|ui|widgets|entities|features|shared|app)\\\//u;
const INLINE_SUPPRESSION_RE =
  /(?:oxlint-disable|eslint-disable|@ts-ignore|@ts-expect-error|@ts-nocheck|oxfmt-ignore)/u;

export function isRuleScript(rel) {
  return isRuleModule(rel) && !rel.startsWith("scripts/lint/meta/");
}

export function checkRuleScriptSource(rel, code) {
  const errors = [];
  const { program } = parseSync(rel, code, { sourceType: "module" });
  walkAst(program, (node) => {
    if (node.type === "Literal" && typeof node.value === "string") {
      if (INLINE_PATH_RE.test(node.value)) {
        errors.push(
          `${rel}: inline path literal "${node.value}" is forbidden (move it to sibling .toml)`,
        );
      }
    }
    if (node.type === "Literal" && node.regex && DIR_FILTER_REGEX_RE.test(node.regex.pattern)) {
      errors.push(
        `${rel}: directory-filter regex /${node.regex.pattern}/ is forbidden (enforce globally + .toml exceptions)`,
      );
    }
  });
  return errors;
}

const ENTRY_KEYS = {
  allow: ["what", "reason"],
  exceptions: ["files", "what", "reason", "expiry"],
};
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/u;

function isNonEmptyStrings(value) {
  return Array.isArray(value) && value.length > 0 && value.every((v) => typeof v === "string");
}

function validateFiles(label, files, exists, errors) {
  if (!isNonEmptyStrings(files)) {
    errors.push(`${label}: "files" must be a non-empty array of paths`);
    return;
  }
  for (const file of files) {
    if (ANY_TEST_RE.test(file)) {
      errors.push(`${label}: test file "${file}" cannot be listed as an exception`);
    }
    if (!exists(file)) {
      errors.push(`${label}: path "${file}" does not exist (remove dead entry)`);
    }
  }
}

function validateExpiry(label, expiry, today, errors) {
  if (typeof expiry !== "string" || !DATE_RE.test(expiry) || Number.isNaN(Date.parse(expiry))) {
    errors.push(`${label}: "expiry" must be a date like "2027-03-31"`);
  } else if (expiry < today) {
    errors.push(`${label}: expired on ${expiry}; fix the code or renew it with a reason`);
  }
}

function validateEntry(label, section, entry, { exists, today }, errors) {
  for (const key of Object.keys(entry)) {
    if (!ENTRY_KEYS[section].includes(key)) {
      errors.push(`${label}: disallowed key "${key}" (allowed: ${ENTRY_KEYS[section].join(", ")})`);
    }
  }
  if (!isNonEmptyStrings(entry.what)) {
    errors.push(`${label}: "what" must be a non-empty array of strings`);
  }
  if (typeof entry.reason !== "string" || entry.reason.trim() === "") {
    errors.push(`${label}: "reason" is required`);
  }
  if (section === "exceptions") {
    validateFiles(label, entry.files, exists, errors);
  }
  if (entry.expiry !== undefined) {
    validateExpiry(label, entry.expiry, today, errors);
  }
}

function grantsOf(entry) {
  const what = isNonEmptyStrings(entry.what) ? entry.what : [];
  const files = isNonEmptyStrings(entry.files) ? entry.files : [undefined];
  return files.flatMap((file) => what.map((value) => (file ? `${value}" for "${file}` : value)));
}

function isSorted(values) {
  return values.every((value, index) => index === 0 || values[index - 1] <= value);
}

/** One fixed order, so a diff shows only what was granted or revoked. */
function validateOrder(rel, section, entries, errors) {
  entries.forEach((entry, index) => {
    for (const key of ["what", "files"]) {
      if (isNonEmptyStrings(entry[key]) && !isSorted(entry[key])) {
        errors.push(`${rel} [[${section}]] #${index + 1}: "${key}" must be sorted`);
      }
    }
  });
  const keys = entries.map((entry) => JSON.stringify([entry.what ?? [], entry.files ?? []]));
  if (!isSorted(keys)) {
    errors.push(`${rel}: [[${section}]] entries must be sorted by "what", then "files"`);
  }
}

function validateEntries(rel, section, entries, options, errors) {
  if (!Array.isArray(entries)) {
    errors.push(
      `${rel}: write [[${section}]] entries with what and reason, not a [${section}] table`,
    );
    return;
  }
  validateOrder(rel, section, entries, errors);
  const seen = new Set();
  entries.forEach((entry, index) => {
    const label = `${rel} [[${section}]] #${index + 1}`;
    validateEntry(label, section, entry, options, errors);
    for (const grant of grantsOf(entry)) {
      if (seen.has(grant)) {
        errors.push(`${label}: "${grant}" is granted twice`);
      }
      seen.add(grant);
    }
  });
}

const RUNTIME_ONLY = ["async", "throw"];

/**
 * A pure file that needs to throw or to await is doing a handler's work: the interpreter once
 * sat beside Effect this way. So these two are never excepted outside the handler layers.
 */
function checkRuntimeWorkStaysInHandlers(rel, entries, errors) {
  for (const entry of Array.isArray(entries) ? entries : []) {
    const what = isNonEmptyStrings(entry.what) ? entry.what : [];
    const files = isNonEmptyStrings(entry.files) ? entry.files : [];
    const granted = what.filter((value) => RUNTIME_ONLY.includes(value));
    const pureFiles = files.filter(
      (file) => !file.split("/").some((segment) => HANDLER_SEGMENTS.has(segment)),
    );
    for (const file of granted.length > 0 ? pureFiles : []) {
      errors.push(
        `${rel}: "${granted.join('", "')}" cannot be excepted for "${file}"; only a handler layer (${[...HANDLER_SEGMENTS].join(", ")}) throws or awaits, so move that part there`,
      );
    }
  }
}

const SECTION_READERS = {
  allow: ["loadAllow", "listAllowances"],
  exceptions: ["createExceptionFilter"],
};

/** Entries nobody reads are never checked for staleness, so each section needs its reader. */
function checkSectionsAreRead(rel, sections, scriptCode, errors) {
  const called = new Set();
  walkAst(parseSync(rel, scriptCode, { sourceType: "module" }).program, (node) => {
    if (node.type === "CallExpression" && node.callee.type === "Identifier") {
      called.add(node.callee.name);
    }
  });
  for (const section of sections) {
    const readers = SECTION_READERS[section] ?? [];
    if (readers.length > 0 && !readers.some((reader) => called.has(reader))) {
      errors.push(
        `${rel}: [[${section}]] is never read (its script must call ${readers.join(" or ")})`,
      );
    }
  }
}

export function checkConfigSource(
  rel,
  content,
  {
    hasSiblingScript = true,
    exists = (targetPath) => fs.existsSync(path.join(ROOT_DIR, targetPath)),
    scriptCode,
    today = new Date().toISOString().slice(0, 10),
  } = {},
) {
  const errors = [];
  if (!hasSiblingScript) {
    const matchingScript = path.basename(rel).replace(/\.toml$/u, ".mjs");
    errors.push(`${rel}: missing sibling lint script "${matchingScript}"`);
    return errors;
  }

  const parsed = parseToml(content, rel);
  for (const [sectionName, value] of Object.entries(parsed)) {
    if (!Object.hasOwn(ENTRY_KEYS, sectionName)) {
      errors.push(
        `${rel}: disallowed section [${sectionName}] (only [[allow]] and [[exceptions]] are allowed in rule configs)`,
      );
      continue;
    }
    validateEntries(rel, sectionName, value, { exists, today }, errors);
    checkRuntimeWorkStaysInHandlers(rel, value, errors);
  }
  if (scriptCode !== undefined) {
    checkSectionsAreRead(rel, Object.keys(parsed), scriptCode, errors);
  }
  return errors;
}

export function checkInlineSuppressionsSource(rel, content) {
  const errors = [];
  const lines = content.split("\n");
  for (let i = 0; i < lines.length; i++) {
    if (INLINE_SUPPRESSION_RE.test(lines[i])) {
      errors.push(`${rel}:${i + 1}: inline lint/type suppression comment is forbidden`);
    }
  }
  return errors;
}

const TEST_SUFFIX = ".test.mjs";

/**
 * The tests of a rule live beside it as `<rule>.test.mjs`: every rule has one, and no test file
 * collects the tests of several rules.
 */
export function checkTestPlacement(lintFiles) {
  const errors = [];
  const present = new Set(lintFiles);
  for (const rel of lintFiles) {
    if (rel.endsWith(TEST_SUFFIX)) {
      const script = `${rel.slice(0, -TEST_SUFFIX.length)}.mjs`;
      if (!present.has(script)) {
        errors.push(`${rel}: a test file must sit beside the script it tests (${script})`);
      }
    } else if (isRuleScript(rel) && !present.has(rel.replace(/\.mjs$/u, TEST_SUFFIX))) {
      errors.push(`${rel}: rule has no test file (${rel.replace(/\.mjs$/u, TEST_SUFFIX)})`);
    }
  }
  return errors;
}

export function checkMetaLint(allSrcFiles) {
  const errors = [];
  const lintFiles = walkFiles(LINT_DIR).map((full) => path.relative(ROOT_DIR, full));
  errors.push(...checkTestPlacement(lintFiles));
  for (const full of walkFiles(LINT_DIR)) {
    const rel = path.relative(ROOT_DIR, full);
    if (isRuleScript(rel)) {
      errors.push(...checkRuleScriptSource(rel, fs.readFileSync(full, "utf8")));
    }
  }
  for (const configPath of findConfigFiles(LINT_DIR)) {
    const rel = path.relative(ROOT_DIR, configPath);
    const matchingScript = configPath.replace(/\.toml$/u, ".mjs");
    errors.push(
      ...checkConfigSource(rel, fs.readFileSync(configPath, "utf8"), {
        hasSiblingScript: fs.existsSync(matchingScript),
        scriptCode: fs.existsSync(matchingScript)
          ? fs.readFileSync(matchingScript, "utf8")
          : undefined,
      }),
    );
  }
  for (const full of allSrcFiles) {
    if (!full.endsWith(".ts") && !full.endsWith(".tsx")) {
      continue;
    }
    const rel = path.relative(ROOT_DIR, full);
    errors.push(...checkInlineSuppressionsSource(rel, fs.readFileSync(full, "utf8")));
  }
  return errors;
}
