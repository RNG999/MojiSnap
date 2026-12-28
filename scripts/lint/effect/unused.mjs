import { walkAst } from "../shared/ast.mjs";

const EFFECT_SPECS = [
  { file: "src/entities/ocr/model/ops.ts", scopeDirs: ["src/entities/ocr/model/"], label: "OcrOp" },
  {
    file: "src/app/model/content/cmd.ts",
    scopeDirs: ["src/app/model/content/", "src/app/entrypoints/content/"],
    label: "ContentCmd",
  },
];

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

export function checkUnusedEffects(parsedFiles) {
  const errors = [];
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
  return errors;
}
