import { walkAst } from "./ast.mjs";

const STATIC_SOURCE_NODES = new Set([
  "ImportDeclaration",
  "ExportNamedDeclaration",
  "ExportAllDeclaration",
]);

function staticString(node) {
  if (node?.type === "Literal" && typeof node.value === "string") {
    return node.value;
  }
  if (node?.type === "TemplateLiteral" && node.expressions.length === 0) {
    return node.quasis[0].value.cooked;
  }
  return undefined;
}

function isImportMetaGlob(node) {
  const callee = node.type === "CallExpression" ? node.callee : undefined;
  return (
    callee?.type === "MemberExpression" &&
    callee.object?.type === "MetaProperty" &&
    (callee.property?.name ?? callee.property?.value) === "glob"
  );
}

/**
 * Every way a module can pull in another one: import, re-export, import() and import("…") types.
 * `spec` is undefined when the target cannot be decided statically; callers must fail closed on it.
 */
export function collectModuleSources(program) {
  const sources = [];
  walkAst(program, (node) => {
    if (STATIC_SOURCE_NODES.has(node.type)) {
      if (node.source) {
        sources.push({ spec: staticString(node.source), node });
      }
    } else if (node.type === "ImportExpression" || node.type === "TSImportType") {
      sources.push({ spec: staticString(node.source), node });
    } else if (isImportMetaGlob(node)) {
      sources.push({ spec: undefined, node });
    }
  });
  return sources;
}
