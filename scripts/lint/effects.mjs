import fs from "node:fs";
import path from "node:path";
import { ANY_TEST_RE, ROOT_DIR } from "./files.mjs";

const IMPORT_SPEC_RE = /(?:from|import)\s+["']([^"']+)["']/gu;
const INTERPRETER_CALL_RE = /(?<!function\s+)\b(?:interpretAsync|interpretSync|startProgram)\s*\(/u;
const FORBIDDEN_MODEL_IO = [
  ["chrome.*", /\bchrome\./u],
  ["fetch()", /\bfetch\s*\(/u],
  ["navigator.storage", /\bnavigator\.storage\b/u],
  ["ort.*", /\bort\./u],
];
const EFFECT_SPECS = [
  { file: "src/entities/ocr/model/ops.ts", scopeDirs: ["src/entities/ocr/model/"], label: "OcrOp" },
  {
    file: "src/app/model/content/cmd.ts",
    scopeDirs: ["src/app/model/content/", "src/app/entrypoints/content/"],
    label: "ContentCmd",
  },
];

function checkImports(rel, code, isPure, errors) {
  for (const m of code.matchAll(IMPORT_SPEC_RE)) {
    const spec = m[1];
    if (/\.(test|pbt|fuzz|e2e)(?:\.tsx?)?$/u.test(spec)) {
      errors.push(`${rel}: 本番コードからテストモジュール "${spec}" を import できません`);
    }
    if (isPure && spec.startsWith(".") && /(?:^|\/)api(?:\/|$)/u.test(spec)) {
      errors.push(`${rel}: 純粋層（model/lib）から Handler 層 "${spec}" を import できません`);
    }
  }
}

function checkModelIo(rel, code, errors) {
  for (const [label, re] of FORBIDDEN_MODEL_IO) {
    if (re.test(code)) {
      errors.push(
        `${rel}: model/ 内で ${label} を直接呼べません（Effect / Cmd 経由にしてください）`,
      );
    }
  }
}

function checkUnusedEffects(prodContents, errors) {
  for (const spec of EFFECT_SPECS) {
    const src = prodContents.get(spec.file);
    if (!src) {
      continue;
    }
    const kinds = Array.from(src.matchAll(/readonly\s+kind\s*:\s*"([^"]+)"/gu), (m) => m[1]);
    const consumers = [...prodContents.entries()].filter(
      ([rel]) => spec.scopeDirs.some((dir) => rel.startsWith(dir)) && rel !== spec.file,
    );
    for (const kind of kinds) {
      if (!consumers.some(([, code]) => code.includes(`"${kind}"`))) {
        errors.push(
          `${spec.file}: ${spec.label} のエフェクト "${kind}" が未使用です（UnusedEffect）`,
        );
      }
    }
  }
}

export function checkEffects(allFiles) {
  const errors = [];
  const prodContents = new Map();

  for (const full of allFiles) {
    const rel = path.relative(ROOT_DIR, full);
    if (!/\.(ts|tsx)$/u.test(rel) || ANY_TEST_RE.test(rel)) {
      continue;
    }
    const code = fs.readFileSync(full, "utf8");
    prodContents.set(rel, code);

    const isModel = /\/model\//u.test(rel);
    const isPure = isModel || /\/lib\//u.test(rel);
    checkImports(rel, code, isPure, errors);
    if (isModel) {
      checkModelIo(rel, code, errors);
    }
    if (isPure && INTERPRETER_CALL_RE.test(code)) {
      errors.push(
        `${rel}: model/・lib/ 内でインタプリタを実行できません（解釈は api/・entrypoints/ で行ってください）`,
      );
    }
  }

  checkUnusedEffects(prodContents, errors);
  return errors;
}
