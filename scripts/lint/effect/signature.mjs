import { walkAst } from "../shared/ast.mjs";
import { loadAllow } from "../shared/config.mjs";
import { importedFile } from "../shared/imports.mjs";

/** `f: () => A`, `f(): A` and `new (): A` all let a capability escape through an effect. */
const FUNCTION_TYPES = new Set(["TSFunctionType", "TSMethodSignature", "TSConstructorType"]);
const EFFECT_DEF_NAME_RE = /(?:Op|Cmd|Answers)$/u;

/** Utility types permitted anywhere in the type graph of an effect signature (*Op / *Cmd / *Answers). */
const allowedUtilityTypes = loadAllow(import.meta.url);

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

function indexReexports(fromRel, stmt, byRel, reexports) {
  const spec = stmt.source?.value;
  if (typeof spec !== "string" || !spec.startsWith(".")) {
    return;
  }
  const targetRel = importedFile(fromRel, spec, byRel);
  if (!targetRel) {
    return;
  }
  for (const s of stmt.specifiers ?? []) {
    if (s.exported?.type === "Identifier" && s.local?.type === "Identifier") {
      reexports.set(s.exported.name, { targetRel, exportName: s.local.name });
    }
  }
}

function indexFileTypes(file, byRel) {
  const defs = new Map();
  const imports = new Map();
  const reexports = new Map();

  for (const stmt of file.program.body ?? []) {
    if (stmt.type === "ImportDeclaration") {
      indexImports(file.rel, stmt, byRel, imports);
      continue;
    }
    if (stmt.type === "ExportNamedDeclaration" && stmt.source) {
      indexReexports(file.rel, stmt, byRel, reexports);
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
  return { defs, imports, reexports };
}

function buildTypeGraph(parsedFiles) {
  const byRel = new Map(parsedFiles.map((f) => [f.rel, f]));
  const graph = new Map();
  for (const file of parsedFiles) {
    graph.set(file.rel, indexFileTypes(file, byRel));
  }
  return graph;
}

function findTypeDefinition(graph, fileRel, typeName, depth = 0) {
  if (depth > 8) {
    return undefined;
  }
  const index = graph.get(fileRel);
  if (!index) {
    return undefined;
  }
  const localDef = index.defs.get(typeName);
  if (localDef) {
    return { fileRel, node: localDef };
  }
  const target = index.imports.get(typeName) ?? index.reexports.get(typeName);
  if (!target) {
    return undefined;
  }
  return findTypeDefinition(graph, target.targetRel, target.exportName, depth + 1);
}

function collectTypeParams(declNode) {
  const params = new Set();
  for (const p of declNode.typeParameters?.params ?? []) {
    if (p.name?.type === "Identifier") {
      params.add(p.name.name);
    }
  }
  walkAst(declNode, (inner) => {
    if (inner.type !== "TSMappedType") {
      return;
    }
    const keyNode = inner.key ?? inner.typeParameter?.name;
    if (keyNode?.type === "Identifier") {
      params.add(keyNode.name);
    }
  });
  return params;
}

function checkTypeBody(ctx, fileRel, declNode, trace) {
  const body = declNode.type === "TSTypeAliasDeclaration" ? declNode.typeAnnotation : declNode.body;
  const typeParams = collectTypeParams(declNode);

  const follow = (refName) => {
    if (allowedUtilityTypes.has(refName) || typeParams.has(refName)) {
      return;
    }
    const definition = findTypeDefinition(ctx.graph, fileRel, refName);
    if (!definition) {
      ctx.errors.push(
        `${ctx.originRel}: effect signature "${ctx.rootName}" transitively references disallowed ambient/external type "${refName}" via ${trace}`,
      );
      return;
    }
    const visitKey = `${definition.fileRel}::${refName}`;
    if (ctx.visited.has(visitKey)) {
      return;
    }
    ctx.visited.add(visitKey);
    checkTypeBody(ctx, definition.fileRel, definition.node, `${trace} -> ${refName}`);
  };

  // What an interface inherits is part of the signature too.
  for (const heritage of declNode.extends ?? []) {
    if (heritage.expression?.type === "Identifier") {
      follow(heritage.expression.name);
    }
  }

  walkAst(body, (inner) => {
    if (FUNCTION_TYPES.has(inner.type)) {
      ctx.errors.push(
        `${ctx.originRel}: effect signature "${ctx.rootName}" transitively contains function type via ${trace} (capability escape / higher-order effect forbidden)`,
      );
      return;
    }
    if (inner.type !== "TSTypeReference") {
      return;
    }
    if (inner.typeName?.type === "TSQualifiedName") {
      ctx.errors.push(
        `${ctx.originRel}: effect signature "${ctx.rootName}" transitively references qualified ambient type via ${trace}`,
      );
      return;
    }
    if (inner.typeName?.type !== "Identifier") {
      return;
    }
    follow(inner.typeName.name);
  });
}

export function checkEffectSignatures(parsedFiles) {
  const errors = [];
  const graph = buildTypeGraph(parsedFiles);

  for (const { rel, program } of parsedFiles) {
    walkAst(program, (node) => {
      if (
        (node.type === "TSTypeAliasDeclaration" || node.type === "TSInterfaceDeclaration") &&
        node.id?.type === "Identifier" &&
        EFFECT_DEF_NAME_RE.test(node.id.name) &&
        !node.typeParameters?.params?.length
      ) {
        const ctx = {
          graph,
          originRel: rel,
          rootName: node.id.name,
          visited: new Set([`${rel}::${node.id.name}`]),
          errors,
        };
        checkTypeBody(ctx, rel, node, node.id.name);
      }
    });
  }
  return errors;
}
