import { walkAst } from "../shared/ast.mjs";

function collectTaggedUnions(program) {
  const specs = [];
  walkAst(program, (node) => {
    if (node.type !== "TSTypeAliasDeclaration" || node.id?.type !== "Identifier") {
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

export function checkUnusedEffects(parsedFiles) {
  const errors = [];
  const emitted = new Set(parsedFiles.flatMap((file) => [...collectEmittedKinds(file.program)]));
  for (const { rel, program } of parsedFiles) {
    for (const { label, kinds } of collectTaggedUnions(program)) {
      for (const kind of kinds.filter((declared) => !emitted.has(declared))) {
        errors.push(`${rel}: unused ${label} variant "${kind}" (nothing builds it)`);
      }
    }
  }
  return errors;
}
