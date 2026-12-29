import fs from "node:fs";
import path from "node:path";
import { parseSync } from "oxc-parser";
import { walkAst } from "../shared/ast.mjs";
import { findConfigFiles, parseToml } from "../shared/config.mjs";
import { ANY_TEST_RE, ROOT_DIR, walkFiles } from "../shared/files.mjs";

const LINT_DIR = path.join(ROOT_DIR, "scripts/lint");
const INLINE_PATH_RE = /^src\//u;
const DIR_FILTER_REGEX_RE = /\\\/(?:model|lib|ui|widgets|entities|features|shared|app)\\\//u;
const INLINE_SUPPRESSION_RE =
  /(?:oxlint-disable|eslint-disable|@ts-ignore|@ts-expect-error|@ts-nocheck|oxfmt-ignore)/u;
const LAYERS_CONFIG_REL = "scripts/lint/layers.toml";
const ALLOWED_CONFIG_SECTIONS = new Set(["exceptions"]);

function isRuleScript(rel) {
  if (!rel.endsWith(".mjs") || rel.endsWith(".test.mjs")) {
    return false;
  }
  return (
    rel !== "scripts/lint/index.mjs" &&
    !rel.startsWith("scripts/lint/shared/") &&
    !rel.startsWith("scripts/lint/meta/")
  );
}

function checkRuleScriptAst(full, rel, errors) {
  const code = fs.readFileSync(full, "utf8");
  const { program } = parseSync(full, code);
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
}

function validatePathList(rel, sectionName, paths, errors) {
  if (!Array.isArray(paths)) {
    errors.push(`${rel} [${sectionName}]: "paths" must be an array`);
    return;
  }
  const seen = new Set();
  for (const targetPath of paths) {
    if (seen.has(targetPath)) {
      errors.push(`${rel} [${sectionName}]: duplicate path "${targetPath}"`);
    }
    seen.add(targetPath);
    if (ANY_TEST_RE.test(targetPath)) {
      errors.push(
        `${rel} [${sectionName}]: test file "${targetPath}" cannot be listed as an exception`,
      );
    }
    if (!fs.existsSync(path.join(ROOT_DIR, targetPath))) {
      errors.push(
        `${rel} [${sectionName}]: path "${targetPath}" does not exist (remove dead entry)`,
      );
    }
  }
}

const FILE_EXT_RE = /\.(?:ts|tsx|js|mjs|cjs)$/u;

function validateOptionString(rel, key, val, errors) {
  if (FILE_EXT_RE.test(val)) {
    errors.push(
      `${rel} [options]: file path "${val}" in "${key}" is forbidden (use [exceptions] with stale detection instead)`,
    );
    return;
  }
  if (
    (key.endsWith("_dir") || key.endsWith("_dirs") || INLINE_PATH_RE.test(val)) &&
    !fs.existsSync(path.join(ROOT_DIR, val))
  ) {
    errors.push(`${rel} [options]: directory ${key}="${val}" does not exist`);
  }
}

function validateOptionPaths(rel, options, errors) {
  for (const [key, val] of Object.entries(options)) {
    const entries = Array.isArray(val) ? val : [val];
    for (const entry of entries) {
      if (typeof entry === "string") {
        validateOptionString(rel, key, entry, errors);
      }
    }
  }
}

function checkLayersConfig(rel, parsed, errors) {
  for (const [sectionName, value] of Object.entries(parsed)) {
    if (sectionName !== "layers") {
      errors.push(`${rel}: disallowed section [${sectionName}] (only [layers] is allowed)`);
      continue;
    }
    if (value && typeof value === "object") {
      validateOptionPaths(rel, value, errors);
    }
  }
}

function checkConfigFile(full, errors) {
  const rel = path.relative(ROOT_DIR, full);
  const parsed = parseToml(fs.readFileSync(full, "utf8"), rel);
  if (rel === LAYERS_CONFIG_REL) {
    checkLayersConfig(rel, parsed, errors);
    return;
  }

  const matchingScript = full.replace(/\.toml$/u, ".mjs");
  if (!fs.existsSync(matchingScript)) {
    errors.push(`${rel}: missing sibling lint script "${path.basename(matchingScript)}"`);
    return;
  }

  for (const [sectionName, value] of Object.entries(parsed)) {
    if (!ALLOWED_CONFIG_SECTIONS.has(sectionName)) {
      errors.push(
        `${rel}: disallowed section [${sectionName}] (only [exceptions] is allowed in rule configs)`,
      );
      continue;
    }
    validatePathList(rel, sectionName, value?.paths, errors);
  }
}

function checkNoInlineSuppressions(allSrcFiles, errors) {
  for (const full of allSrcFiles) {
    if (!full.endsWith(".ts") && !full.endsWith(".tsx")) {
      continue;
    }
    const rel = path.relative(ROOT_DIR, full);
    const lines = fs.readFileSync(full, "utf8").split("\n");
    for (let i = 0; i < lines.length; i++) {
      if (INLINE_SUPPRESSION_RE.test(lines[i])) {
        errors.push(`${rel}:${i + 1}: inline lint/type suppression comment is forbidden`);
      }
    }
  }
}

export function checkMetaLint(allSrcFiles) {
  const errors = [];
  for (const full of walkFiles(LINT_DIR)) {
    const rel = path.relative(ROOT_DIR, full);
    if (isRuleScript(rel)) {
      checkRuleScriptAst(full, rel, errors);
    }
  }
  for (const configPath of findConfigFiles(LINT_DIR)) {
    checkConfigFile(configPath, errors);
  }
  checkNoInlineSuppressions(allSrcFiles, errors);
  return errors;
}
