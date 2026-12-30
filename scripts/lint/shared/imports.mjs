import path from "node:path";
import { walkAst } from "./ast.mjs";
import { staticString } from "./globals.mjs";

/** Statements that name another module: imports and re-exports. */
export const STATIC_SOURCE_NODES = new Set([
  "ImportDeclaration",
  "ExportNamedDeclaration",
  "ExportAllDeclaration",
]);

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

/** The source file a relative specifier points at, or undefined (packages, missing files). */
export function importedFile(fromRel, spec, byRel) {
  if (typeof spec !== "string" || !spec.startsWith(".")) {
    return undefined;
  }
  const base = path.posix.normalize(path.posix.join(path.posix.dirname(fromRel), spec));
  const candidates = [`${base}.ts`, `${base}.tsx`, `${base}/index.ts`, `${base}/index.tsx`];
  return candidates.find((candidate) => byRel.has(candidate));
}
