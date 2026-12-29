import path from "node:path";
import { walkAst } from "../shared/ast.mjs";
import { loadRuleConfig } from "../shared/config.mjs";

const config = loadRuleConfig(import.meta.url);
const ENTRYPOINTS_DIR = config.options?.entrypoints_dir ?? "";

function resolveImportTarget(fromRel, spec, byRel) {
  if (typeof spec !== "string" || !spec.startsWith(".")) {
    return undefined;
  }
  const base = path.posix.normalize(path.posix.join(path.posix.dirname(fromRel), spec));
  const candidates = [`${base}.ts`, `${base}.tsx`, `${base}/index.ts`, `${base}/index.tsx`];
  return candidates.find((c) => byRel.has(c));
}

function buildImportAdjacency(parsedFiles, byRel) {
  const adj = new Map();
  for (const { rel, program } of parsedFiles) {
    const deps = new Set();
    walkAst(program, (node) => {
      if (node.type !== "ImportDeclaration" && node.type !== "ExportNamedDeclaration") {
        return;
      }
      const target = resolveImportTarget(rel, node.source?.value, byRel);
      if (target) {
        deps.add(target);
      }
    });
    adj.set(rel, deps);
  }
  return adj;
}

export function checkReachableModules(parsedFiles) {
  const errors = [];
  const byRel = new Map(parsedFiles.map((f) => [f.rel, f]));
  const adj = buildImportAdjacency(parsedFiles, byRel);

  const reachable = new Set();
  const queue = parsedFiles.filter((f) => f.rel.startsWith(ENTRYPOINTS_DIR)).map((f) => f.rel);

  for (const root of queue) {
    reachable.add(root);
  }
  while (queue.length > 0) {
    const cur = queue.shift();
    for (const next of adj.get(cur) ?? []) {
      if (!reachable.has(next)) {
        reachable.add(next);
        queue.push(next);
      }
    }
  }

  for (const { rel } of parsedFiles) {
    if (!reachable.has(rel)) {
      errors.push(`${rel}: unreachable module from ${ENTRYPOINTS_DIR} (dead code)`);
    }
  }
  return errors;
}
