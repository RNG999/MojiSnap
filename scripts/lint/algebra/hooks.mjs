import { walkAst } from "../shared/ast.mjs";

const REACT_HOOK_RE =
  /^use(?:State|Effect|LayoutEffect|Ref|Memo|Callback|Reducer|Context|Transition|DeferredValue|SyncExternalStore|Id|ImperativeHandle)$/u;

function resolveCalleeName(callee) {
  if (callee?.type === "Identifier") {
    return callee.name;
  }
  if (callee?.type === "MemberExpression" && callee.property?.type === "Identifier") {
    return callee.property.name;
  }
  return "";
}

export function checkNoReactHooks(parsedFiles) {
  const errors = [];
  for (const { rel, program } of parsedFiles) {
    walkAst(program, (node) => {
      if (node.type !== "CallExpression") {
        return;
      }
      const calleeName = resolveCalleeName(node.callee);
      if (REACT_HOOK_RE.test(calleeName)) {
        errors.push(
          `${rel}: React Hook "${calleeName}" は全面禁止です（状態・副作用は TEA model/cmd に集約してください）`,
        );
      }
    });
  }
  return errors;
}
