import { walkAst } from "../shared/ast.mjs";

const ALLOWED_CAST_FILES = new Set([
  "src/shared/model/brand.ts",
  "src/shared/model/refinement.ts",
  "src/shared/model/match.ts",
  "src/shared/model/effect.ts",
  "src/shared/api/tea.ts",
]);

const TEST_FILE_RE = /\.(?:test|pbt|fuzz|e2e)\.ts$/u;

function isConstAssertion(node) {
  return (
    node.typeAnnotation?.type === "TSTypeReference" &&
    node.typeAnnotation.typeName?.type === "Identifier" &&
    node.typeAnnotation.typeName.name === "const"
  );
}

export function checkNoTypeCasts(parsedFiles) {
  const errors = [];
  for (const { rel, program } of parsedFiles) {
    if (ALLOWED_CAST_FILES.has(rel) || TEST_FILE_RE.test(rel)) {
      continue;
    }
    walkAst(program, (node) => {
      if (node.type === "TSAsExpression" && !isConstAssertion(node)) {
        errors.push(
          `${rel}: 型キャスト (as) は禁止です（型ガード関数・スマートコンストラクタを使ってください）`,
        );
      }
      if (node.type === "TSTypeAssertion") {
        errors.push(`${rel}: angle-bracket 型キャストは禁止です（型ガード関数を使ってください）`);
      }
    });
  }
  return errors;
}
