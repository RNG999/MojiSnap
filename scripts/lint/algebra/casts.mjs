import { walkAst } from "../shared/ast.mjs";
import { loadExceptionSet } from "../shared/config.mjs";

const ALLOWED_CAST_FILES = loadExceptionSet(import.meta.url);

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
    if (ALLOWED_CAST_FILES.has(rel)) {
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
