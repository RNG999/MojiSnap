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

function validatePathList(rel, sectionName, paths, exists, errors) {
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
    if (!exists(targetPath)) {
      errors.push(
        `${rel} [${sectionName}]: path "${targetPath}" does not exist (remove dead entry)`,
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
    if (!ALLOWED_CONFIG_SECTIONS.has(sectionName)) {
      errors.push(
        `${rel}: disallowed section [${sectionName}] (only [exceptions] is allowed in rule configs)`,
      );
      continue;
    }
    for (const key of Object.keys(value ?? {})) {
      if (key !== "paths") {
        errors.push(`${rel} [${sectionName}]: disallowed key "${key}" (only "paths" is allowed)`);
      }
    }
    validatePathList(rel, sectionName, value?.paths, exists, errors);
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

export function checkMetaLint(allSrcFiles) {
  const errors = [];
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
