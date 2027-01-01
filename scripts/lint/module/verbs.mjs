import { walkAst } from "../shared/ast.mjs";

const VERB_RE = /^[a-z]+(?=[A-Z])/u;
const REPLACED_VERBS = new Map([
  ["make", "name it create…: one word for making a value"],
  ["resolve", "name it after what it does (decide…, pick…, …Of)"],
]);

function namedFunctions(program) {
  const found = [];
  walkAst(program, (node) => {
    if (node.type === "FunctionDeclaration" && node.id) {
      found.push({ name: node.id.name, fn: node });
    }
    if (
      node.type === "VariableDeclarator" &&
      node.id.type === "Identifier" &&
      (node.init?.type === "ArrowFunctionExpression" || node.init?.type === "FunctionExpression")
    ) {
      found.push({ name: node.id.name, fn: node.init });
    }
  });
  return found;
}

function returnsPromise(fn) {
  const annotation = fn.returnType?.typeAnnotation;
  return (
    fn.async || (annotation?.type === "TSTypeReference" && annotation.typeName.name === "Promise")
  );
}

/**
 * One verb for one role in the names of functions: `create` makes a value, `get` returns what is
 * at hand (so it does not wait), and `resolve` says nothing about what is done.
 */
export function checkFunctionVerbs(parsedFiles, parsedTestFiles = []) {
  const errors = [];
  for (const { rel, program } of [...parsedFiles, ...parsedTestFiles]) {
    for (const { name, fn } of namedFunctions(program)) {
      const verb = VERB_RE.exec(name)?.[0];
      const advice = REPLACED_VERBS.get(verb);
      if (advice) {
        errors.push(`${rel}: function '${name}' starts with '${verb}'; ${advice}`);
      }
      if (verb === "get" && returnsPromise(fn)) {
        errors.push(
          `${rel}: function '${name}' waits for its result; name it load…, since a get returns what is at hand`,
        );
      }
    }
  }
  return errors;
}
