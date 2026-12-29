import { walkAst } from "../shared/ast.mjs";
import { createExceptionFilter } from "../shared/config.mjs";

const reportWithExceptions = createExceptionFilter(import.meta.url);

function checkMemberIo(rel, node, fileErrors) {
  if (node.object?.type !== "Identifier") {
    return;
  }
  const obj = node.object.name;
  const prop = node.property?.type === "Identifier" ? node.property.name : "";
  if (obj === "chrome" || obj === "ort") {
    fileErrors.push(`${rel}: direct ${obj}.* call is forbidden (route through Effect / Cmd / api)`);
  }
  if (obj === "navigator" && prop === "storage") {
    fileErrors.push(
      `${rel}: direct navigator.storage call is forbidden (route through Effect / Cmd / api)`,
    );
  }
}

export function checkNoDirectIo(parsedFiles) {
  const errors = [];
  for (const { rel, program } of parsedFiles) {
    const fileErrors = [];
    walkAst(program, (node) => {
      if (node.type === "MemberExpression") {
        checkMemberIo(rel, node, fileErrors);
      } else if (
        node.type === "CallExpression" &&
        node.callee?.type === "Identifier" &&
        node.callee.name === "fetch"
      ) {
        fileErrors.push(
          `${rel}: direct fetch() call is forbidden (route through Effect / Cmd / api)`,
        );
      }
    });
    reportWithExceptions(rel, fileErrors, errors);
  }
  return errors;
}
