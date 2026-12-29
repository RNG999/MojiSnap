import { walkAst } from "../shared/ast.mjs";

export function checkNoSwitch(parsedFiles) {
  const errors = [];
  for (const { rel, program } of parsedFiles) {
    walkAst(program, (node) => {
      if (node.type === "SwitchStatement") {
        errors.push(`${rel}: switch 文は禁止です（matchKind / matchBy を使用してください）`);
      }
    });
  }
  return errors;
}
