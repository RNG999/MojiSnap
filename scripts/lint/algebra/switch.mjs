import { walkAst } from "../shared/ast.mjs";

export function checkNoSwitch(parsedFiles) {
  const errors = [];
  for (const { rel, program } of parsedFiles) {
    walkAst(program, (node) => {
      if (node.type === "SwitchStatement") {
        errors.push(`${rel}: switch statement is forbidden (use matchKind / matchBy)`);
      }
    });
  }
  return errors;
}
