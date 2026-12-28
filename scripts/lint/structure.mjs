import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(scriptDir, "../..");
const srcDir = path.join(rootDir, "src");

const ALLOWED_APP_SEGMENTS = new Set([
  "api",
  "entrypoints",
  "model",
  "providers",
  "routes",
  "styles",
]);
const CO_LOCATED_TEST_RE = /\.(test|pbt|fuzz)\.(ts|tsx)$/u;
const ANY_TEST_RE = /\.(test|pbt|fuzz|e2e)\.(ts|tsx)$/u;
const IMPORT_SPEC_RE = /(?:from|import)\s+["']([^"']+)["']/gu;
const VAGUE_NAME_RE = /(?:^|[-./])(helper|helpers|util|utils|common)(?:[-./]|$)/iu;

const errors = [];

function walkFiles(dir, acc = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkFiles(full, acc);
    } else {
      acc.push(full);
    }
  }
  return acc;
}

function checkAppSegments() {
  const appDir = path.join(srcDir, "app");
  if (!fs.existsSync(appDir)) {
    return;
  }
  for (const entry of fs.readdirSync(appDir, { withFileTypes: true })) {
    if (!entry.isDirectory()) {
      errors.push(
        `src/app/${entry.name}: src/app/ 直下にファイルは置けません（標準セグメント配下に配置してください）`,
      );
      continue;
    }
    if (!ALLOWED_APP_SEGMENTS.has(entry.name)) {
      errors.push(
        `src/app/${entry.name}: FSD 標準外のセグメント名です（許可: ${[...ALLOWED_APP_SEGMENTS].join(", ")}）`,
      );
    }
  }
}

function checkNamingAndTests(allFiles) {
  if (fs.existsSync(path.join(rootDir, "tests"))) {
    errors.push(
      "tests/: トップレベル tests/ は禁止です。対象ファイルの隣に 1対N で配置してください",
    );
  }

  for (const full of allFiles) {
    const rel = path.relative(rootDir, full);

    if (rel.includes("_")) {
      errors.push(`${rel}: パスにアンダースコア '_' は使用できません`);
    }
    if (VAGUE_NAME_RE.test(rel)) {
      errors.push(`${rel}: 曖昧なファイル・ディレクトリ名（helper/util/common）は禁止です`);
    }

    if (rel.endsWith(".e2e.ts")) {
      if (!rel.startsWith("src/app/entrypoints/")) {
        errors.push(`${rel}: E2E テストは src/app/entrypoints/ 配下に配置してください`);
      }
      continue;
    }

    const match = CO_LOCATED_TEST_RE.exec(rel);
    if (!match) {
      continue;
    }
    const base = full.replace(CO_LOCATED_TEST_RE, "");
    const hasSource = fs.existsSync(`${base}.ts`) || fs.existsSync(`${base}.tsx`);
    if (!hasSource) {
      errors.push(
        `${rel}: 対応する実装ファイル（${path.relative(rootDir, base)}.ts{,x}）が存在しません（1対N 対応違反）`,
      );
    }
  }
}

const FORBIDDEN_MODEL_IO = [
  ["chrome.*", /\bchrome\./u],
  ["fetch()", /\bfetch\s*\(/u],
  ["navigator.storage", /\bnavigator\.storage\b/u],
  ["ort.*", /\bort\./u],
];

function checkModelIoPurity(rel, code) {
  for (const [label, re] of FORBIDDEN_MODEL_IO) {
    if (re.test(code)) {
      errors.push(
        `${rel}: model/ 内で ${label} を直接呼べません（Effect / Cmd 経由にしてください）`,
      );
    }
  }
}

function checkFileImports(rel, code, isPure) {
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

const REACT_HOOK_CALL_RE =
  /\buse(?:State|Effect|LayoutEffect|Ref|Memo|Callback|Reducer|Context|Transition|DeferredValue|SyncExternalStore|Id|ImperativeHandle)\s*\(/u;

function checkAlgebraicTypeDiscipline(rel, code, isModel) {
  if (/\bswitch\s*\(/u.test(code)) {
    errors.push(`${rel}: switch 文は禁止です（matchKind / matchBy を使用してください）`);
  }
  if (/\|\s*null\b|\bnull\s*\|/u.test(code)) {
    errors.push(`${rel}: null 型ユニオンは禁止です（Maybe<T> を使用してください）`);
  }
  if (/\):\s*(?:Promise<)?[^;\n{]*\|\s*undefined\b/u.test(code)) {
    errors.push(`${rel}: 戻り値型に '| undefined' は禁止です（Maybe<T> を返してください）`);
  }
  if (
    isModel &&
    rel !== "src/shared/model/maybe.ts" &&
    /\|\s*undefined\b|\bundefined\s*\|/u.test(code)
  ) {
    errors.push(`${rel}: model/ 内で '| undefined' は禁止です（Maybe<T> を使用してください）`);
  }
  if (isModel && /\bthrow\b/u.test(code)) {
    errors.push(`${rel}: model/ 内で throw は禁止です（Result<T, E> を返してください）`);
  }
  if (REACT_HOOK_CALL_RE.test(code)) {
    errors.push(
      `${rel}: React Hook は全面禁止です（状態・副作用は TEA model/cmd に集約してください）`,
    );
  }
}

function checkEffectPurityAndBoundaries(allFiles) {
  for (const full of allFiles) {
    const rel = path.relative(rootDir, full);
    if (!/\.(ts|tsx)$/u.test(rel) || ANY_TEST_RE.test(rel)) {
      continue;
    }
    const code = fs.readFileSync(full, "utf8");
    const isModel = /\/model\//u.test(rel);
    const isPure = isModel || /\/lib\//u.test(rel);

    checkFileImports(rel, code, isPure);
    if (isModel) {
      checkModelIoPurity(rel, code);
    }
    if (
      isPure &&
      rel !== "src/shared/model/effect.ts" &&
      /\b(?:interpretAsync|interpretSync|startProgram)\s*\(/u.test(code)
    ) {
      errors.push(
        `${rel}: model/・lib/ 内でインタプリタを実行できません（解釈は api/・entrypoints/ で行ってください）`,
      );
    }
    checkAlgebraicTypeDiscipline(rel, code, isModel);
  }
}

function checkUnusedEffects(allFiles) {
  const effectSpecs = [
    {
      file: "src/entities/ocr/model/ops.ts",
      scopeDirs: ["src/entities/ocr/model/"],
      label: "OcrOp",
    },
    {
      file: "src/app/model/content/cmd.ts",
      scopeDirs: ["src/app/model/content/", "src/app/entrypoints/content/"],
      label: "ContentCmd",
    },
  ];

  const prodContents = new Map();
  for (const full of allFiles) {
    const rel = path.relative(rootDir, full);
    if (/\.(ts|tsx)$/u.test(rel) && !ANY_TEST_RE.test(rel)) {
      prodContents.set(rel, fs.readFileSync(full, "utf8"));
    }
  }

  for (const spec of effectSpecs) {
    const src = prodContents.get(spec.file);
    if (!src) {
      continue;
    }
    const kinds = Array.from(src.matchAll(/readonly\s+kind\s*:\s*"([^"]+)"/gu), (m) => m[1]);
    const consumerFiles = [...prodContents.entries()].filter(
      ([rel]) => spec.scopeDirs.some((dir) => rel.startsWith(dir)) && rel !== spec.file,
    );
    for (const kind of kinds) {
      const needle = `"${kind}"`;
      const used = consumerFiles.some(([, code]) => code.includes(needle));
      if (!used) {
        errors.push(
          `${spec.file}: ${spec.label} のエフェクト "${kind}" が未使用です（UnusedEffect）`,
        );
      }
    }
  }
}

const allFiles = walkFiles(srcDir);
checkAppSegments();
checkNamingAndTests(allFiles);
checkEffectPurityAndBoundaries(allFiles);
checkUnusedEffects(allFiles);

if (errors.length > 0) {
  console.error("[lint:structure] Structure lint failed:");
  for (const msg of errors) {
    console.error(`  - ${msg}`);
  }
  process.exit(1);
}

console.log(
  "[lint:structure] OK (app segments, 1:N test colocation, effect purity & wiring verified)",
);
