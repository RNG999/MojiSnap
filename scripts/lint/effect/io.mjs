import { walkAst } from "../shared/ast.mjs";
import { loadExceptionSet } from "../shared/config.mjs";

const ALLOWED_IO_FILES = loadExceptionSet(import.meta.url);

function checkMemberIo(rel, node, errors) {
  if (node.object?.type !== "Identifier") {
    return;
  }
  const obj = node.object.name;
  const prop = node.property?.type === "Identifier" ? node.property.name : "";
  if (obj === "chrome" || obj === "ort") {
    errors.push(`${rel}: ${obj}.* を直接呼べません（Effect / Cmd / api 境界経由にしてください）`);
  }
  if (obj === "navigator" && prop === "storage") {
    errors.push(
      `${rel}: navigator.storage を直接呼べません（Effect / Cmd / api 境界経由にしてください）`,
    );
  }
}

export function checkNoDirectIo(parsedFiles) {
  const errors = [];
  for (const { rel, program } of parsedFiles) {
    if (ALLOWED_IO_FILES.has(rel)) {
      continue;
    }
    walkAst(program, (node) => {
      if (node.type === "MemberExpression") {
        checkMemberIo(rel, node, errors);
      } else if (
        node.type === "CallExpression" &&
        node.callee?.type === "Identifier" &&
        node.callee.name === "fetch"
      ) {
        errors.push(
          `${rel}: fetch() を直接呼べません（Effect / Cmd / api 境界経由にしてください）`,
        );
      }
    });
  }
  return errors;
}
