import { walkAst } from "../shared/ast.mjs";

const EFFECT_BUILDERS = new Set(["pure", "perform", "flatMap", "map", "subst"]);
const PERFORM_WRAPPER_RE = /^[a-z]+Perform$/u;

function isEffectBuilder(name) {
  return EFFECT_BUILDERS.has(name) || PERFORM_WRAPPER_RE.test(name);
}

export function checkNoDiscardedEffects(parsedFiles) {
  const errors = [];
  for (const { rel, program } of parsedFiles) {
    walkAst(program, (node) => {
      if (node.type !== "ExpressionStatement") {
        return;
      }
      const expr = node.expression;
      if (
        expr?.type === "CallExpression" &&
        expr.callee?.type === "Identifier" &&
        isEffectBuilder(expr.callee.name)
      ) {
        errors.push(
          `${rel}: discarded Freer effect "${expr.callee.name}()" (bind via flatMap or return it)`,
        );
      }
    });
  }
  return errors;
}
