import path from "node:path";
import { walkAst } from "../shared/ast.mjs";

function resolveImportTarget(fromRel, spec, byRel) {
  if (typeof spec !== "string" || !spec.startsWith(".")) {
    return undefined;
  }
  const base = path.posix.normalize(path.posix.join(path.posix.dirname(fromRel), spec));
  const candidates = [`${base}.ts`, `${base}.tsx`, `${base}/index.ts`, `${base}/index.tsx`];
  return candidates.find((c) => byRel.has(c));
}

function isTypeOnlyEdge(node) {
  return node.importKind === "type" || node.exportKind === "type";
}

function collectEdges(parsedFiles, byRel) {
  const allEdges = [];
  const valueEdges = [];
  for (const { rel, program } of parsedFiles) {
    walkAst(program, (node) => {
      if (node.type !== "ImportDeclaration" && node.type !== "ExportNamedDeclaration") {
        return;
      }
      const target = resolveImportTarget(rel, node.source?.value, byRel);
      if (!target || target === rel) {
        return;
      }
      allEdges.push([rel, target]);
      if (!isTypeOnlyEdge(node)) {
        valueEdges.push([rel, target]);
      }
    });
  }
  return { allEdges, valueEdges };
}

function findCycle(adj) {
  const state = new Map();
  const stack = [];

  function dfs(node) {
    state.set(node, 1);
    stack.push(node);
    for (const next of adj.get(node) ?? []) {
      const s = state.get(next) ?? 0;
      if (s === 1) {
        return [...stack.slice(stack.indexOf(next)), next];
      }
      if (s === 0) {
        const cycle = dfs(next);
        if (cycle) {
          return cycle;
        }
      }
    }
    stack.pop();
    state.set(node, 2);
    return undefined;
  }

  for (const node of adj.keys()) {
    if ((state.get(node) ?? 0) === 0) {
      const cycle = dfs(node);
      if (cycle) {
        return cycle;
      }
    }
  }
  return undefined;
}

function buildModuleGraph(edges) {
  const adj = new Map();
  for (const [from, to] of edges) {
    if (!adj.has(from)) {
      adj.set(from, new Set());
    }
    adj.get(from).add(to);
  }
  return adj;
}

function buildDirGraphAtDepth(edges, parentDir) {
  const prefix = `${parentDir}/`;
  const adj = new Map();
  for (const [from, to] of edges) {
    if (!from.startsWith(prefix) || !to.startsWith(prefix)) {
      continue;
    }
    const fromChild = from.slice(prefix.length).split("/")[0];
    const toChild = to.slice(prefix.length).split("/")[0];
    if (!fromChild || !toChild || fromChild === toChild) {
      continue;
    }
    if (!adj.has(fromChild)) {
      adj.set(fromChild, new Set());
    }
    adj.get(fromChild).add(toChild);
  }
  return adj;
}

export function checkDirectoryDirection(parsedFiles) {
  const errors = [];
  const byRel = new Map(parsedFiles.map((f) => [f.rel, f]));
  const { allEdges, valueEdges } = collectEdges(parsedFiles, byRel);

  const modCycle = findCycle(buildModuleGraph(allEdges));
  if (modCycle) {
    errors.push(`circular module dependency: ${modCycle.join(" -> ")}`);
  }

  const parentDirs = new Set(["src"]);
  for (const { rel } of parsedFiles) {
    const parts = rel.split("/");
    for (let i = 1; i < parts.length - 1; i++) {
      parentDirs.add(parts.slice(0, i).join("/"));
    }
  }

  for (const parentDir of parentDirs) {
    const cycle = findCycle(buildDirGraphAtDepth(valueEdges, parentDir));
    if (cycle) {
      errors.push(
        `${parentDir}/: circular runtime dependency between children: ${cycle.join(" -> ")}`,
      );
    }
  }
  return errors;
}
