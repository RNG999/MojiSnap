import { FUNCTION_NODES, walkAst } from "./ast.mjs";

export const COLLECTIONS = new Set(["Map", "Set", "WeakMap", "WeakSet"]);
const TYPE_DECLARATIONS = new Set(["TSInterfaceDeclaration", "TSTypeAliasDeclaration"]);

function collect(node, pick) {
  const found = [];
  walkAst(node, (inner) => found.push(...pick(inner)));
  return found;
}

/** The names of the types a node refers to. */
export function typeNamesIn(node) {
  return collect(node, (inner) =>
    inner.type === "TSTypeReference" && inner.typeName?.name ? [inner.typeName.name] : [],
  );
}

function calledNames(node) {
  return collect(node, (inner) =>
    inner.type === "CallExpression" && inner.callee?.type === "Identifier"
      ? [inner.callee.name]
      : [],
  );
}

function makesCollection(node) {
  return node.type === "NewExpression" && COLLECTIONS.has(node.callee?.name);
}

/** A property that can be assigned to, or a collection that can be changed in place. */
function isWritableItself(declaration) {
  return (
    collect(declaration, (inner) =>
      inner.type === "TSPropertySignature" && !inner.readonly ? [inner] : [],
    ).length > 0 || typeNamesIn(declaration).some((name) => COLLECTIONS.has(name))
  );
}

/** Names grow until none is added: what refers to one of them is one of them. */
function closure(seeds, entries, refersTo) {
  const names = new Set(seeds);
  const before = names.size;
  for (const [name, nodes] of entries) {
    if (nodes.some((node) => refersTo(node).some((other) => names.has(other)))) {
      names.add(name);
    }
  }
  return names.size === before ? names : closure(names, entries, refersTo);
}

function groupByName(pairs) {
  const byName = new Map();
  for (const [name, node] of pairs) {
    byName.set(name, [...(byName.get(name) ?? []), node]);
  }
  return [...byName];
}

function declaredFunction(node) {
  if (node.type === "FunctionDeclaration" && node.id) {
    return [[node.id.name, node]];
  }
  return node.type === "VariableDeclarator" && node.id?.name && FUNCTION_NODES.has(node.init?.type)
    ? [[node.id.name, node.init]]
    : [];
}

/** What a function gives back, as far as it can be read: its return type, else its whole body. */
function givesBack(fn, types) {
  if (fn.returnType) {
    return typeNamesIn(fn.returnType).some((name) => types.has(name) || COLLECTIONS.has(name))
      ? ["*"]
      : [];
  }
  return [
    ...collect(fn.body, (inner) => (makesCollection(inner) ? ["*"] : [])),
    ...calledNames(fn.body),
  ];
}

/**
 * `readonly` stops a write to the property it is on and no further, while the state of a value is
 * all that is reached from it (Tschantz & Ernst, Javari, OOPSLA 2005, 3.2; 8.3 on a const that
 * protects only the local state). These are the names that promise nothing of what is reached: the types that hold a writable property or a collection, those
 * that refer to one of them, and the functions that give one back. A name stands for every
 * declaration of it, in whatever module.
 */
export function collectWritable(parsedFiles) {
  const programs = parsedFiles.map(({ program }) => program);
  const typeEntries = groupByName(
    programs.flatMap((program) =>
      collect(program, (node) =>
        TYPE_DECLARATIONS.has(node.type) && node.id?.name ? [[node.id.name, node]] : [],
      ),
    ),
  );
  const types = closure(
    typeEntries.filter(([, nodes]) => nodes.some(isWritableItself)).map(([name]) => name),
    typeEntries,
    typeNamesIn,
  );
  const functionEntries = groupByName(
    programs.flatMap((program) => collect(program, declaredFunction)),
  );
  const makers = closure(["*"], functionEntries, (fn) => givesBack(fn, types));
  makers.delete("*");
  return { types, makers };
}
