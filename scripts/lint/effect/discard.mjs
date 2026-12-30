import { walkAst } from "../shared/ast.mjs";

const EFFECT_BUILDERS = new Set(["pure", "perform", "flatMap", "map", "subst"]);
const PERFORM_WRAPPER_RE = /^[a-z]+Perform$/u;
const EFFECT_TYPE = "Effect";
const FUNCTIONS = new Set(["FunctionDeclaration", "FunctionExpression", "ArrowFunctionExpression"]);

function referencedType(typeNode) {
  return typeNode?.type === "TSTypeReference" && typeNode.typeName?.type === "Identifier"
    ? typeNode.typeName.name
    : undefined;
}

/** `Effect` and every alias of it (`type OcrEffect<A> = Effect<…>`), to any depth. */
function effectTypeNames(parsedFiles) {
  const aliases = [];
  for (const { program } of parsedFiles) {
    walkAst(program, (node) => {
      if (node.type === "TSTypeAliasDeclaration") {
        aliases.push([node.id.name, referencedType(node.typeAnnotation)]);
      }
    });
  }
  const names = new Set([EFFECT_TYPE]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const [alias, target] of aliases) {
      if (names.has(target) && !names.has(alias)) {
        names.add(alias);
        grew = true;
      }
    }
  }
  return names;
}

/** Names of the functions declared to return an effect; calling one only builds a description. */
function effectFunctionNames(parsedFiles) {
  const effectTypes = effectTypeNames(parsedFiles);
  const names = new Set();
  const returnsEffect = (fn) =>
    FUNCTIONS.has(fn?.type) && effectTypes.has(referencedType(fn.returnType?.typeAnnotation));
  for (const { program } of parsedFiles) {
    walkAst(program, (node) => {
      if (node.type === "FunctionDeclaration" && returnsEffect(node)) {
        names.add(node.id?.name);
      }
      if (node.type === "VariableDeclarator" && returnsEffect(node.init)) {
        names.add(node.id?.name);
      }
    });
  }
  return names;
}

export function checkNoDiscardedEffects(parsedFiles) {
  const errors = [];
  const effectFunctions = effectFunctionNames(parsedFiles);
  const buildsEffect = (name) =>
    EFFECT_BUILDERS.has(name) || PERFORM_WRAPPER_RE.test(name) || effectFunctions.has(name);
  for (const { rel, program } of parsedFiles) {
    walkAst(program, (node) => {
      if (node.type !== "ExpressionStatement") {
        return;
      }
      const expr = node.expression;
      if (
        expr?.type === "CallExpression" &&
        expr.callee?.type === "Identifier" &&
        buildsEffect(expr.callee.name)
      ) {
        errors.push(
          `${rel}: discarded Freer effect "${expr.callee.name}()" (bind via flatMap or return it)`,
        );
      }
    });
  }
  return errors;
}
