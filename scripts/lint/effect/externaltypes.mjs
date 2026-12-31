import { walkAst } from "../shared/ast.mjs";
import { createExceptionFilter, loadAllow } from "../shared/config.mjs";
import { HANDLER_SEGMENTS } from "../shared/files.mjs";
import {
  buildTypeGraph,
  findTypeDefinition,
  mappedKeys,
  walkScoped,
} from "../shared/typegraph.mjs";

const reportWithExceptions = createExceptionFilter(import.meta.url);
const dataTypes = loadAllow(import.meta.url);
const NAMING_NODES = new Set(["TSTypeReference", "TSInterfaceHeritage", "TSClassImplements"]);
const AS_CONST = "const";

function isHandlerLayer(rel) {
  return rel.split("/").some((part) => HANDLER_SEGMENTS.has(part));
}

function packageNames(program) {
  const names = new Map();
  for (const stmt of program.body) {
    const spec = stmt.type === "ImportDeclaration" ? stmt.source.value : undefined;
    if (spec !== undefined && !spec.startsWith(".")) {
      for (const specifier of stmt.specifiers) {
        names.set(specifier.local.name, spec);
      }
    }
  }
  return names;
}

function inferredNames(node) {
  const names = new Set();
  walkAst(node, (inner) => {
    if (inner.type === "TSInferType") {
      names.add(inner.typeParameter.name.name);
    }
  });
  return names;
}

function dottedName(node) {
  if (node?.type === "Identifier") {
    return [node.name];
  }
  if (node?.type === "TSQualifiedName" || node?.type === "MemberExpression") {
    return [...dottedName(node.left ?? node.object), (node.right ?? node.property).name];
  }
  return [];
}

/**
 * The types `node` names that src does not define, each with the src types it was reached
 * through. A src type is followed to its definition, so a type cannot hide one behind a name.
 */
function externalTypes(ctx, rel, node, trace) {
  const found = [];
  const bound = new Set([...mappedKeys(node), ...inferredNames(node)]);
  walkScoped(node, new Set(), (inner, scope) => {
    if (inner.type === "TSImportType") {
      found.push({ name: "import()", trace });
    }
    const [root, ...members] = NAMING_NODES.has(inner.type)
      ? dottedName(inner.typeName ?? inner.expression)
      : [];
    if (root === undefined || root === AS_CONST || scope.has(root) || bound.has(root)) {
      return;
    }
    const dotted = [root, ...members].join(".");
    const spec = ctx.packages.get(rel).get(root);
    const definition = spec === undefined ? findTypeDefinition(ctx.graph, rel, root) : undefined;
    if (!definition) {
      found.push({ name: spec === undefined ? dotted : `${spec}:${dotted}`, trace });
      return;
    }
    const key = `${definition.fileRel}::${root}`;
    if (!ctx.visited.has(key)) {
      ctx.visited.add(key);
      found.push(...externalTypes(ctx, definition.fileRel, definition.node, [...trace, root]));
    }
  });
  return found;
}

/**
 * Outside the handler layers, code gains a capability only through what it is passed, so the
 * types it names say what it can reach. Only data types may be named: those src defines from
 * data types, and those the .toml lists.
 */
export function checkExternalTypes(parsedFiles) {
  const errors = [];
  const graph = buildTypeGraph(parsedFiles);
  const packages = new Map(parsedFiles.map(({ rel, program }) => [rel, packageNames(program)]));
  for (const { rel, program } of parsedFiles) {
    if (isHandlerLayer(rel)) {
      continue;
    }
    const ctx = { graph, packages, visited: new Set() };
    const fileErrors = externalTypes(ctx, rel, program, [])
      .filter(({ name }) => !dataTypes.has(name))
      .map(({ name, trace }) => ({
        kind: name,
        message: `${rel}: type "${name}"${trace.length > 0 ? ` (reached through ${trace.join(" -> ")})` : ""} is not a data type effect/externaltypes.toml lists; a pure layer must not be handed a capability`,
      }));
    reportWithExceptions(rel, fileErrors, errors);
  }
  return errors;
}
