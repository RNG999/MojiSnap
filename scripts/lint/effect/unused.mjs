import { walkAst } from "../shared/ast.mjs";

const EFFECT_TYPE_NAME_RE = /(?:Op|Cmd|Msg)$/u;

function collectDeclaredEffects(program) {
  const specs = [];
  walkAst(program, (node) => {
    if (
      node.type !== "TSTypeAliasDeclaration" ||
      node.id?.type !== "Identifier" ||
      !EFFECT_TYPE_NAME_RE.test(node.id.name)
    ) {
      return;
    }
    const kinds = new Set();
    walkAst(node.typeAnnotation, (inner) => {
      if (
        inner.type === "TSPropertySignature" &&
        inner.key?.type === "Identifier" &&
        inner.key.name === "kind" &&
        inner.typeAnnotation?.typeAnnotation?.type === "TSLiteralType" &&
        typeof inner.typeAnnotation.typeAnnotation.literal?.value === "string"
      ) {
        kinds.add(inner.typeAnnotation.typeAnnotation.literal.value);
      }
    });
    if (kinds.size > 0) {
      specs.push({ label: node.id.name, kinds: [...kinds] });
    }
  });
  return specs;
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

function checkSpecKinds(fileRel, spec, parsedFiles, emittedByFile, errors) {
  for (const kind of spec.kinds) {
    const isUsed = parsedFiles.some(
      (other) => other.rel !== fileRel && emittedByFile.get(other.rel)?.has(kind),
    );
    if (!isUsed) {
      errors.push(`${fileRel}: unused ${spec.label} effect "${kind}"`);
    }
  }
}

export function checkUnusedEffects(parsedFiles) {
  const errors = [];
  const emittedByFile = new Map(parsedFiles.map((f) => [f.rel, collectEmittedKinds(f.program)]));

  for (const file of parsedFiles) {
    for (const spec of collectDeclaredEffects(file.program)) {
      checkSpecKinds(file.rel, spec, parsedFiles, emittedByFile, errors);
    }
  }
  return errors;
}
