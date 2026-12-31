import { importedFile } from "./imports.mjs";

export const EVERY_NAME = "*";

function nameOf(node) {
  return node.name ?? node.value;
}

/** The re-exports of one module: `export { a as b } from`, `export * as ns from` and `export * from`. */
export function indexReExports(rel, program, byRel) {
  const named = new Map();
  const namespaces = new Map();
  const stars = [];
  for (const stmt of program.body) {
    const target = stmt.source ? importedFile(rel, stmt.source.value, byRel) : undefined;
    if (!target) {
      continue;
    }
    if (stmt.type === "ExportNamedDeclaration") {
      for (const spec of stmt.specifiers) {
        named.set(nameOf(spec.exported), { target, name: nameOf(spec.local) });
      }
    } else if (stmt.type === "ExportAllDeclaration" && stmt.exported) {
      namespaces.set(nameOf(stmt.exported), target);
    } else if (stmt.type === "ExportAllDeclaration") {
      stars.push(target);
    }
  }
  return { named, namespaces, stars };
}

/** True when the module exports `name` only by handing on another module's export. */
export function isReExported({ named, namespaces }, name) {
  return named.has(name) || namespaces.has(name);
}

/**
 * Where `name`, exported from a module, comes from one re-export away, as [file, name] pairs.
 * EVERY_NAME asks for all the module re-exports, and answers with it for a whole module.
 */
export function forwardsOf(index, name) {
  const { named, namespaces, stars } = index;
  const whole = (target) => [target, EVERY_NAME];
  if (name === EVERY_NAME) {
    return [
      ...[...named.values()].map((forward) => [forward.target, forward.name]),
      ...[...namespaces.values()].map(whole),
      ...stars.map(whole),
    ];
  }
  const forward = named.get(name);
  if (forward) {
    return [[forward.target, forward.name]];
  }
  const namespace = namespaces.get(name);
  return namespace ? [whole(namespace)] : stars.map((target) => [target, name]);
}
