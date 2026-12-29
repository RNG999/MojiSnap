import { walkAst } from "../shared/ast.mjs";

function isFunctionInit(init) {
  return init?.type === "ArrowFunctionExpression" || init?.type === "FunctionExpression";
}

function collectImportedSymbols(stmt, importedSymbols) {
  const spec = stmt.source?.value;
  if (typeof spec !== "string" || !spec.startsWith(".")) {
    return;
  }
  for (const s of stmt.specifiers ?? []) {
    if (s.local?.type === "Identifier") {
      importedSymbols.add(s.local.name);
    }
  }
}

function collectVarDecls(stmt, decls, fnNames) {
  for (const d of stmt.declarations ?? []) {
    if (d.id?.type === "Identifier") {
      decls.set(d.id.name, d.init ?? d);
      if (isFunctionInit(d.init)) {
        fnNames.push(d.id.name);
      }
    }
  }
}

function collectSharedSymbols(program) {
  const decls = new Map();
  const fnNames = [];
  const importedSymbols = new Set();

  for (const stmt of program.body ?? []) {
    if (stmt.type === "ImportDeclaration") {
      collectImportedSymbols(stmt, importedSymbols);
      continue;
    }
    const inner = stmt.type === "ExportNamedDeclaration" ? stmt.declaration : stmt;
    if (!inner) {
      continue;
    }
    if (inner.type === "FunctionDeclaration" && inner.id?.type === "Identifier") {
      decls.set(inner.id.name, inner);
      fnNames.push(inner.id.name);
    } else if (inner.type === "VariableDeclaration") {
      collectVarDecls(inner, decls, fnNames);
    } else if (
      (inner.type === "TSTypeAliasDeclaration" || inner.type === "TSInterfaceDeclaration") &&
      inner.id?.type === "Identifier"
    ) {
      decls.set(inner.id.name, inner);
    }
  }
  return { decls, fnNames, importedSymbols };
}

function collectReferencedSymbols(node, allSymbolNames, selfName) {
  const refs = new Set();
  walkAst(node, (inner) => {
    if (
      (inner.type === "Identifier" || inner.type === "JSXIdentifier") &&
      inner.name !== selfName &&
      allSymbolNames.has(inner.name)
    ) {
      refs.add(inner.name);
    }
  });
  return refs;
}

function addUndirectedEdge(adj, a, b) {
  if (!adj.has(a)) {
    adj.set(a, new Set());
  }
  if (!adj.has(b)) {
    adj.set(b, new Set());
  }
  adj.get(a).add(b);
  adj.get(b).add(a);
}

function collectComponent(start, fnSet, adj, visited) {
  const comp = [];
  const queue = [start];
  visited.add(start);
  while (queue.length > 0) {
    const cur = queue.shift();
    if (fnSet.has(cur)) {
      comp.push(cur);
    }
    for (const next of adj.get(cur) ?? []) {
      if (!visited.has(next)) {
        visited.add(next);
        queue.push(next);
      }
    }
  }
  return comp;
}

function countConnectedComponents(fnNames, adj) {
  const fnSet = new Set(fnNames);
  const visited = new Set();
  const components = [];

  for (const start of fnNames) {
    if (!visited.has(start)) {
      components.push(collectComponent(start, fnSet, adj, visited));
    }
  }
  return components;
}

export function checkModuleCohesion(parsedFiles) {
  const errors = [];
  for (const { rel, program } of parsedFiles) {
    if (rel.endsWith(".css.ts") || rel.endsWith("/index.ts") || rel.endsWith("/index.tsx")) {
      continue;
    }
    const { decls, fnNames, importedSymbols } = collectSharedSymbols(program);
    if (fnNames.length < 2) {
      continue;
    }

    const allNames = new Set([...decls.keys(), ...importedSymbols]);
    const adj = new Map();
    for (const [name, node] of decls.entries()) {
      for (const ref of collectReferencedSymbols(node, allNames, name)) {
        addUndirectedEdge(adj, name, ref);
      }
    }

    const components = countConnectedComponents(fnNames, adj);
    if (components.length > 1) {
      const groups = components.map((c) => `[${c.join(", ")}]`).join(" | ");
      errors.push(
        `${rel}: low cohesion (LCOM4=${components.length} > 1); unrelated function groups: ${groups}`,
      );
    }
  }
  return errors;
}
