import { FUNCTION_NODES, walkAst } from "../shared/ast.mjs";
import { loadAllow } from "../shared/config.mjs";
import { importedFile } from "../shared/imports.mjs";
import { forwardsOf, indexReExports } from "../shared/reexports.mjs";

const FUNCTION_TYPES = new Set(["TSFunctionType", "TSMethodSignature", "TSConstructorType"]);
const EFFECT_DEF_NAME_RE = /(?:Op|Cmd|Answers)$/u;
const ANSWERS_CONSTRAINT = "AnswersOf";
const GENERIC_DECLARATIONS = new Set([
  "TSTypeAliasDeclaration",
  "TSInterfaceDeclaration",
  "FunctionDeclaration",
  "TSDeclareFunction",
]);
const INSTANTIATING_CALLS = new Set(["CallExpression", "NewExpression"]);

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

function buildTypeGraph(parsedFiles) {
  const byRel = new Map(parsedFiles.map((f) => [f.rel, f]));
  const graph = new Map();
  for (const file of parsedFiles) {
    graph.set(file.rel, indexFileTypes(file, byRel));
  }
  return graph;
}

function findTypeDefinition(graph, fileRel, typeName, seen = new Set()) {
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

function mappedKeys(node) {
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

function declaredParams(node) {
  return (node.typeParameters?.params ?? []).flatMap((p) =>
    p.name?.type === "Identifier" ? [p.name.name] : [],
  );
}

/** Judges one type: no function types, and every type it names is defined in src or allowed. */
function checkType(ctx, fileRel, typeNode, typeParams, trace) {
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

  walkAst(typeNode, (inner) => {
    if (FUNCTION_TYPES.has(inner.type)) {
      ctx.errors.push(
        `${ctx.originRel}: effect signature "${ctx.rootName}" transitively contains function type via ${trace} (capability escape / higher-order effect forbidden)`,
      );
      return;
    }
    if (inner.type === "TSInterfaceHeritage" && inner.expression?.type === "Identifier") {
      follow(inner.expression.name);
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

function checkTypeBody(ctx, fileRel, declNode, trace) {
  const typeParams = new Set([...declaredParams(declNode), ...mappedKeys(declNode)]);
  const parts =
    declNode.type === "TSTypeAliasDeclaration"
      ? [declNode.typeAnnotation]
      : [...(declNode.extends ?? []), declNode.body];
  for (const part of parts) {
    checkType(ctx, fileRel, part, typeParams, trace);
  }
}

function genericOf(node) {
  if (node.type === "VariableDeclarator" && FUNCTION_NODES.has(node.init?.type)) {
    return [node.id?.name, node.init];
  }
  return GENERIC_DECLARATIONS.has(node.type) ? [node.id?.name, node] : [];
}

function referencedName(typeNode) {
  return typeNode?.type === "TSTypeReference" && typeNode.typeName?.type === "Identifier"
    ? typeNode.typeName.name
    : undefined;
}

/**
 * Which type parameters of each generic stand for operations or their answers: a parameter
 * constrained by AnswersOf<P>, that P, and whatever those are themselves constrained by.
 */
function effectPositions(parsedFiles) {
  const positions = new Map();
  for (const { program } of parsedFiles) {
    walkAst(program, (node) => {
      const [name, generic] = genericOf(node);
      const params = generic?.typeParameters?.params ?? [];
      const named = (typeNode) => params.filter((p) => p.name?.name === referencedName(typeNode));
      const marked = new Set(
        params
          .filter((p) => referencedName(p.constraint) === ANSWERS_CONSTRAINT)
          .flatMap((p) => [p, ...named(p.constraint.typeArguments?.params[0])]),
      );
      for (const param of marked) {
        for (const bound of named(param.constraint)) {
          marked.add(bound);
        }
      }
      if (name !== undefined && marked.size > 0) {
        const indexes = params.flatMap((p, index) => (marked.has(p) ? [index] : []));
        positions.set(name, new Set([...(positions.get(name) ?? []), ...indexes]));
      }
    });
  }
  return positions;
}

function instantiated(node) {
  if (node.type === "TSTypeReference") {
    return referencedName(node);
  }
  return INSTANTIATING_CALLS.has(node.type) && node.callee?.type === "Identifier"
    ? node.callee.name
    : undefined;
}

/** Visits every node with the type parameters in scope where it stands. */
function walkScoped(node, scope, visit) {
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

/** A type given where a generic expects operations or answers is a signature whatever its name. */
function checkInstantiations(graph, positions, { rel, program }, errors) {
  walkScoped(program, new Set(), (node, scope) => {
    const name = instantiated(node);
    const marked = positions.get(name);
    const args = node.typeArguments?.params;
    if (!marked || !args) {
      return;
    }
    for (const index of marked) {
      const arg = args[index];
      if (arg === undefined) {
        continue;
      }
      const rootName = referencedName(arg) ?? `type argument of ${name}`;
      const ctx = { graph, originRel: rel, rootName, visited: new Set(), errors };
      checkType(ctx, rel, arg, new Set([...scope, ...mappedKeys(arg)]), `${name}<…>`);
    }
  });
}

export function checkEffectSignatures(parsedFiles) {
  const errors = [];
  const graph = buildTypeGraph(parsedFiles);
  const positions = effectPositions(parsedFiles);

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
  for (const file of parsedFiles) {
    checkInstantiations(graph, positions, file, errors);
  }
  return [...new Set(errors)];
}
