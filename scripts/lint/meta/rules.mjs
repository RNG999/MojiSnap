import fs from "node:fs";
import path from "node:path";
import { parseSync } from "oxc-parser";
import { walkAst } from "../shared/ast.mjs";
import { findConfigFiles, parseToml } from "../shared/config.mjs";
import { ROOT_DIR, walkFiles } from "../shared/files.mjs";

const LINT_DIR = path.join(ROOT_DIR, "scripts/lint");
const INLINE_PATH_RE = /^src\//u;
const DIR_FILTER_REGEX_RE = /\\\/(?:model|lib|ui|widgets|entities|features|shared|app)\\\//u;
const INLINE_SUPPRESSION_RE =
  /(?:oxlint-disable|eslint-disable|@ts-ignore|@ts-expect-error|@ts-nocheck|oxfmt-ignore)/u;
const ALLOWED_CONFIG_SECTIONS = new Set(["exceptions", "options", "targets"]);

function isRuleScript(rel) {
  if (!rel.endsWith(".mjs")) {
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
          `${rel}: インラインのパス例外 "${node.value}" は禁止です（同名の .toml に外出ししてください）`,
        );
      }
    }
    if (node.type === "Literal" && node.regex && DIR_FILTER_REGEX_RE.test(node.regex.pattern)) {
      errors.push(
        `${rel}: ディレクトリ制限正規表現 /${node.regex.pattern}/ は禁止です（全体適用＋ .toml 許可方式にしてください）`,
      );
    }
  });
}

function validatePathList(rel, sectionName, paths, errors) {
  if (!Array.isArray(paths)) {
    errors.push(`${rel} [${sectionName}]: paths は配列で指定してください`);
    return;
  }
  const seen = new Set();
  for (const targetPath of paths) {
    if (seen.has(targetPath)) {
      errors.push(`${rel} [${sectionName}]: 重複したパス "${targetPath}" があります`);
    }
    seen.add(targetPath);
    if (!fs.existsSync(path.join(ROOT_DIR, targetPath))) {
      errors.push(
        `${rel} [${sectionName}]: 存在しないパス "${targetPath}" が残っています（死んだ例外を削除してください）`,
      );
    }
  }
}

function validateTargets(rel, targets, errors) {
  const seenPaths = new Set();
  for (const target of targets) {
    if (typeof target.path === "string") {
      if (seenPaths.has(target.path)) {
        errors.push(`${rel} [targets]: 重複した path "${target.path}" があります`);
      }
      seenPaths.add(target.path);
      if (!fs.existsSync(path.join(ROOT_DIR, target.path))) {
        errors.push(`${rel} [targets]: 存在しないパス "${target.path}" があります`);
      }
    }
  }
}

function validateOptionDirs(rel, options, errors) {
  for (const [key, val] of Object.entries(options)) {
    if (
      key.endsWith("_dir") &&
      typeof val === "string" &&
      !fs.existsSync(path.join(ROOT_DIR, val))
    ) {
      errors.push(`${rel} [options]: 存在しないディレクトリ ${key}="${val}" があります`);
    }
  }
}

function checkConfigFile(full, errors) {
  const rel = path.relative(ROOT_DIR, full);
  const matchingScript = full.replace(/\.toml$/u, ".mjs");
  if (!fs.existsSync(matchingScript)) {
    errors.push(
      `${rel}: 対応する lint スクリプト（${path.basename(matchingScript)}）が存在しません`,
    );
    return;
  }

  const parsed = parseToml(fs.readFileSync(full, "utf8"), rel);
  for (const [sectionName, value] of Object.entries(parsed)) {
    if (!ALLOWED_CONFIG_SECTIONS.has(sectionName)) {
      errors.push(
        `${rel}: 未許可のセクション名 [${sectionName}] です（許可: ${[...ALLOWED_CONFIG_SECTIONS].join(", ")}）`,
      );
      continue;
    }
    if (sectionName === "exceptions") {
      validatePathList(rel, sectionName, value?.paths, errors);
    } else if (sectionName === "targets" && Array.isArray(value)) {
      validateTargets(rel, value, errors);
    } else if (sectionName === "options" && value && typeof value === "object") {
      validateOptionDirs(rel, value, errors);
    }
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
        errors.push(`${rel}:${i + 1}: ソースコード内のインライン lint/型抑制コメントは禁止です`);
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
