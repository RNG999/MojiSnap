import { walkAst } from "../shared/ast.mjs";
import { loadRuleConfig } from "../shared/config.mjs";

const config = loadRuleConfig(import.meta.url);
const EFFECT_SPECS = config.targets ?? [];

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

function extractStringLiteral(node) {
  const target = node?.type === "TSAsExpression" ? node.expression : node;
  return target?.type === "Literal" && typeof target.value === "string" ? target.value : "";
}

function collectEmittedKinds(program) {
  const values = new Set();
  walkAst(program, (node) => {
    if (node.type === "Property" && node.key?.type === "Identifier" && node.key.name === "kind") {
      const lit = extractStringLiteral(node.value);
      if (lit) {
        values.add(lit);
      }
    }
  });
  return values;
}

export function checkUnusedEffects(parsedFiles) {
  const errors = [];
  const byRel = new Map(parsedFiles.map((f) => [f.rel, f]));
  for (const spec of EFFECT_SPECS) {
    const defFile = byRel.get(spec.path);
    if (!defFile) {
      continue;
    }
    const kinds = collectDeclaredKinds(defFile.program);
    const emitted = new Set();
    for (const file of parsedFiles) {
      if (file.rel === spec.path) {
        continue;
      }
      for (const kind of collectEmittedKinds(file.program)) {
        emitted.add(kind);
      }
    }
    for (const kind of kinds) {
      if (!emitted.has(kind)) {
        errors.push(
          `${spec.path}: ${spec.label} のエフェクト "${kind}" が未使用です（UnusedEffect）`,
        );
      }
    }
  }
  return errors;
}
