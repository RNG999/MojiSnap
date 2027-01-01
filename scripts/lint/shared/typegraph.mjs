import { walkAst } from "./ast.mjs";
import { importedFile } from "./imports.mjs";
import { forwardsOf, indexReExports } from "./reexports.mjs";

function indexImports(fromRel, stmt, byRel, imports) {
  const spec = stmt.source?.value;
  if (typeof spec !== "string" || !spec.startsWith(".")) {
    return;
  }
  const targetRel = importedFile(fromRel, spec, byRel);
  if (!targetRel) {
    return;
  }
  for (const s of stmt.specifiers ?? []) {
    if (s.type === "ImportSpecifier" && s.local?.type === "Identifier") {
      imports.set(s.local.name, { targetRel, exportName: s.imported?.name ?? s.local.name });
    }
  }
}

function indexFileTypes(file, byRel) {
  const defs = new Map();
  const imports = new Map();

  for (const stmt of file.program.body ?? []) {
    if (stmt.type === "ImportDeclaration") {
      indexImports(file.rel, stmt, byRel, imports);
      continue;
    }
    const decl = stmt.type === "ExportNamedDeclaration" ? stmt.declaration : stmt;
    if (
      (decl?.type === "TSTypeAliasDeclaration" || decl?.type === "TSInterfaceDeclaration") &&
      decl.id?.type === "Identifier"
    ) {
      defs.set(decl.id.name, decl);
    }
  }
  return { defs, imports, forwards: indexReExports(file.rel, file.program, byRel) };
}

export function buildTypeGraph(parsedFiles) {
  const byRel = new Map(parsedFiles.map((f) => [f.rel, f]));
  const graph = new Map();
  for (const file of parsedFiles) {
    graph.set(file.rel, indexFileTypes(file, byRel));
  }
  return graph;
}

export function findTypeDefinition(graph, fileRel, typeName, seen = new Set()) {
  const key = `${fileRel}::${typeName}`;
  const index = graph.get(fileRel);
  if (seen.has(key) || !index) {
    return undefined;
  }
  seen.add(key);
  const localDef = index.defs.get(typeName);
  if (localDef) {
    return { fileRel, node: localDef };
  }
  const imported = index.imports.get(typeName);
  const steps = imported
    ? [[imported.targetRel, imported.exportName]]
    : forwardsOf(index.forwards, typeName);
  for (const [targetRel, exportName] of steps) {
    const found = findTypeDefinition(graph, targetRel, exportName, seen);
    if (found) {
      return found;
    }
  }
  return undefined;
}

export function mappedKeys(node) {
  const keys = new Set();
  walkAst(node, (inner) => {
    const keyNode =
      inner.type === "TSMappedType" ? (inner.key ?? inner.typeParameter?.name) : undefined;
    if (keyNode?.type === "Identifier") {
      keys.add(keyNode.name);
    }
  });
  return keys;
}

export function inferredNames(node) {
  const names = new Set();
  walkAst(node, (inner) => {
    if (inner.type === "TSInferType") {
      names.add(inner.typeParameter.name.name);
    }
  });
  return names;
}

export function declaredParams(node) {
  return (node.typeParameters?.params ?? []).flatMap((p) =>
    p.name?.type === "Identifier" ? [p.name.name] : [],
  );
}

/** Visits every node with the type parameters in scope where it stands. */
export function walkScoped(node, scope, visit) {
  if (!node || typeof node !== "object") {
    return;
  }
  if (Array.isArray(node)) {
    for (const item of node) {
      walkScoped(item, scope, visit);
    }
    return;
  }
  const declared = typeof node.type === "string" ? declaredParams(node) : [];
  const inner = declared.length > 0 ? new Set([...scope, ...declared]) : scope;
  if (typeof node.type === "string") {
    visit(node, inner);
  }
  for (const child of Object.values(node)) {
    walkScoped(child, inner, visit);
  }
}
