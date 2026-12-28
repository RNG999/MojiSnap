import { walkAst } from "../shared/ast.mjs";

const INTERPRETER_NAMES = new Set(["interpretAsync", "interpretSync", "startProgram"]);

function checkModelMember(rel, node, errors) {
  if (node.object?.type !== "Identifier") {
    return;
  }
  const obj = node.object.name;
  const prop = node.property?.type === "Identifier" ? node.property.name : "";
  if (obj === "chrome" || obj === "ort") {
    errors.push(`${rel}: model/ 内で ${obj}.* を直接呼べません（Effect / Cmd 経由にしてください）`);
  }
  if (obj === "navigator" && prop === "storage") {
    errors.push(
      `${rel}: model/ 内で navigator.storage を直接呼べません（Effect / Cmd 経由にしてください）`,
    );
  }
}

function checkCallNode(rel, node, isModel, isPure, errors) {
  if (node.callee?.type !== "Identifier") {
    return;
  }
  const name = node.callee.name;
  if (isModel && name === "fetch") {
    errors.push(`${rel}: model/ 内で fetch() を直接呼べません（Effect / Cmd 経由にしてください）`);
  }
  if (isPure && INTERPRETER_NAMES.has(name)) {
    errors.push(
      `${rel}: model/・lib/ 内で ${name}() を実行できません（解釈は api/・entrypoints/ で行ってください）`,
    );
  }
}

export function checkEffectPurity(parsedFiles) {
  const errors = [];
  for (const { rel, program } of parsedFiles) {
    const isModel = /\/model\//u.test(rel);
    const isPure = isModel || /\/lib\//u.test(rel);

    walkAst(program, (node) => {
      if (node.type === "ImportDeclaration") {
        const spec = node.source?.value;
        if (
          isPure &&
          typeof spec === "string" &&
          spec.startsWith(".") &&
          /(?:^|\/)api(?:\/|$)/u.test(spec)
        ) {
          errors.push(`${rel}: 純粋層（model/lib）から Handler 層 "${spec}" を import できません`);
        }
      } else if (isModel && node.type === "MemberExpression") {
        checkModelMember(rel, node, errors);
      } else if (node.type === "CallExpression") {
        checkCallNode(rel, node, isModel, isPure, errors);
      }
    });
  }
  return errors;
}
