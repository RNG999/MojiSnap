import { walkAst } from "../shared/ast.mjs";

export function checkTestImports(parsedFiles) {
  const errors = [];
  for (const { rel, program } of parsedFiles) {
    walkAst(program, (node) => {
      if (node.type !== "ImportDeclaration") {
        return;
      }
      const spec = node.source?.value;
      if (typeof spec === "string" && /\.(test|pbt|fuzz|e2e)(?:\.tsx?)?$/u.test(spec)) {
        errors.push(`${rel}: production code cannot import test module "${spec}"`);
      }
    });
  }
  return errors;
}
