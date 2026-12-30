import { walkAst } from "../shared/ast.mjs";

/** Every React hook is named `use` or `useSomething`; new ones are banned without a list. */
const REACT_HOOK_RE = /^use(?:[A-Z]|$)/u;
const REACT_PACKAGES = new Set(["react", "react-dom"]);

function calleeNameOf(callee) {
  if (callee?.type === "Identifier") {
    return callee.name;
  }
  if (callee?.type === "MemberExpression" && callee.property?.type === "Identifier") {
    return callee.property.name;
  }
  return "";
}

function checkReactImport(rel, node, errors) {
  if (node.importKind === "type") {
    return;
  }
  for (const spec of node.specifiers) {
    if (spec.type !== "ImportSpecifier") {
      errors.push(
        `${rel}: importing all of "${node.source.value}" is forbidden (it hides hooks; import the names you need)`,
      );
    } else if (REACT_HOOK_RE.test(spec.imported.name)) {
      errors.push(
        `${rel}: React hook "${spec.imported.name}" is forbidden (keep state/effects in TEA model/cmd)`,
      );
    }
  }
}

export function checkNoReactHooks(parsedFiles) {
  const errors = [];
  for (const { rel, program } of parsedFiles) {
    walkAst(program, (node) => {
      if (node.type === "ImportDeclaration" && REACT_PACKAGES.has(node.source.value)) {
        checkReactImport(rel, node, errors);
      }
      if (
        (node.type === "ClassDeclaration" || node.type === "ClassExpression") &&
        rel.endsWith(".tsx")
      ) {
        errors.push(
          `${rel}: class components are forbidden (they hold state; keep it in TEA model/cmd)`,
        );
      }
      if (node.type !== "CallExpression") {
        return;
      }
      const calleeName = calleeNameOf(node.callee);
      if (REACT_HOOK_RE.test(calleeName)) {
        errors.push(
          `${rel}: React hook "${calleeName}" is forbidden (keep state/effects in TEA model/cmd)`,
        );
      }
    });
  }
  return errors;
}
