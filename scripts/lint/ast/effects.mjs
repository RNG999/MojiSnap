import { walkAst } from "./parse.mjs";

const INTERPRETER_NAMES = new Set(["interpretAsync", "interpretSync", "startProgram"]);
const EFFECT_SPECS = [
  { file: "src/entities/ocr/model/ops.ts", scopeDirs: ["src/entities/ocr/model/"], label: "OcrOp" },
  {
    file: "src/app/model/content/cmd.ts",
    scopeDirs: ["src/app/model/content/", "src/app/entrypoints/content/"],
    label: "ContentCmd",
  },
];

function checkImportNode(rel, node, isPure, errors) {
  const spec = node.source?.value;
  if (typeof spec !== "string") {
    return;
  }
  if (/\.(test|pbt|fuzz|e2e)(?:\.tsx?)?$/u.test(spec)) {
    errors.push(`${rel}: 本番コードからテストモジュール "${spec}" を import できません`);
  }
  if (isPure && spec.startsWith(".") && /(?:^|\/)api(?:\/|$)/u.test(spec)) {
    errors.push(`${rel}: 純粋層（model/lib）から Handler 層 "${spec}" を import できません`);
  }
}

function checkModelMember(rel, node, errors) {
  if (node.object?.type !== "Identifier") {
    return;
  }
  const obj = node.object.name;
  const prop = node.property?.type === "Identifier" ? node.property.name : "";
  if (obj === "chrome" || obj === "ort") {
    errors.push(`${rel}: model/ 内で ${obj}.* を直接呼べません（Effect / Cmd 経由にしてください）`);
  }
  if (obj === "navigator" && prop === "storage") {
    errors.push(
      `${rel}: model/ 内で navigator.storage を直接呼べません（Effect / Cmd 経由にしてください）`,
    );
  }
}

function checkCallNode(rel, node, isModel, isPure, errors) {
  if (node.callee?.type !== "Identifier") {
    return;
  }
  const name = node.callee.name;
  if (isModel && name === "fetch") {
    errors.push(`${rel}: model/ 内で fetch() を直接呼べません（Effect / Cmd 経由にしてください）`);
  }
  if (isPure && INTERPRETER_NAMES.has(name)) {
    errors.push(
      `${rel}: model/・lib/ 内で ${name}() を実行できません（解釈は api/・entrypoints/ で行ってください）`,
    );
  }
}

function collectDeclaredKinds(program) {
  const kinds = new Set();
  walkAst(program, (node) => {
    if (
      node.type === "TSPropertySignature" &&
      node.key?.type === "Identifier" &&
      node.key.name === "kind" &&
      node.typeAnnotation?.typeAnnotation?.type === "TSLiteralType" &&
      typeof node.typeAnnotation.typeAnnotation.literal?.value === "string"
    ) {
      kinds.add(node.typeAnnotation.typeAnnotation.literal.value);
    }
  });
  return [...kinds];
}

function collectStringLiterals(program) {
  const values = new Set();
  walkAst(program, (node) => {
    if (node.type === "Literal" && typeof node.value === "string") {
      values.add(node.value);
    }
  });
  return values;
}

function checkUnusedEffects(parsedFiles, errors) {
  const byRel = new Map(parsedFiles.map((f) => [f.rel, f]));
  for (const spec of EFFECT_SPECS) {
    const defFile = byRel.get(spec.file);
    if (!defFile) {
      continue;
    }
    const kinds = collectDeclaredKinds(defFile.program);
    const usedLiterals = new Set();
    for (const file of parsedFiles) {
      if (file.rel === spec.file || !spec.scopeDirs.some((dir) => file.rel.startsWith(dir))) {
        continue;
      }
      for (const lit of collectStringLiterals(file.program)) {
        usedLiterals.add(lit);
      }
    }
    for (const kind of kinds) {
      if (!usedLiterals.has(kind)) {
        errors.push(
          `${spec.file}: ${spec.label} のエフェクト "${kind}" が未使用です（UnusedEffect）`,
        );
      }
    }
  }
}

export function checkEffects(parsedFiles) {
  const errors = [];
  for (const { rel, program } of parsedFiles) {
    const isModel = /\/model\//u.test(rel);
    const isPure = isModel || /\/lib\//u.test(rel);

    walkAst(program, (node) => {
      if (node.type === "ImportDeclaration") {
        checkImportNode(rel, node, isPure, errors);
      } else if (isModel && node.type === "MemberExpression") {
        checkModelMember(rel, node, errors);
      } else if (node.type === "CallExpression") {
        checkCallNode(rel, node, isModel, isPure, errors);
      }
    });
  }
  checkUnusedEffects(parsedFiles, errors);
  return errors;
}
