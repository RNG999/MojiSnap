import path from "node:path";
import { walkAst } from "../shared/ast.mjs";
import { loadAllow } from "../shared/config.mjs";
import { HANDLER_SEGMENTS } from "../shared/files.mjs";
import { importedFile } from "../shared/imports.mjs";

const ANY_NAME = "*";

function isHandlerLayer(rel) {
  return rel.split("/").some((part) => HANDLER_SEGMENTS.has(part));
}

function declaredNames(stmt) {
  if (stmt.type === "ExportDefaultDeclaration") {
    return ["default"];
  }
  if (stmt.type !== "ExportNamedDeclaration" || stmt.source) {
    return [];
  }
  const declared = stmt.declaration?.declarations?.map((d) => d.id?.name) ?? [
    stmt.declaration?.id?.name,
  ];
  return [...declared, ...stmt.specifiers.map((spec) => spec.exported.name)];
}

/** Where the re-exports of `stmt` take `name`: [file, name there], or undefined if they do not. */
function forwardOf(rel, stmt, name, byRel) {
  if (!stmt.source) {
    return undefined;
  }
  const target = importedFile(rel, stmt.source.value, byRel);
  if (!target) {
    return undefined;
  }
  if (stmt.type === "ExportAllDeclaration") {
    const isNamespace = Boolean(stmt.exported);
    const matches = name === ANY_NAME || !isNamespace || stmt.exported.name === name;
    return matches ? [target, isNamespace ? ANY_NAME : name] : undefined;
  }
  if (stmt.type !== "ExportNamedDeclaration") {
    return undefined;
  }
  if (name === ANY_NAME) {
    return [target, ANY_NAME];
  }
  const spec = stmt.specifiers.find((s) => s.exported.name === name);
  return spec ? [target, spec.local.name] : undefined;
}

/** The files that actually define `name` as seen from `rel`, following barrels to the end. */
function definingFiles(rel, name, byRel, seen = new Set()) {
  const key = `${rel}::${name}`;
  if (seen.has(key)) {
    return [];
  }
  seen.add(key);
  const origins = [];
  for (const stmt of byRel.get(rel)?.body ?? []) {
    if (name === ANY_NAME || declaredNames(stmt).includes(name)) {
      origins.push(rel);
    }
    const forward = forwardOf(rel, stmt, name, byRel);
    if (forward) {
      origins.push(...definingFiles(forward[0], forward[1], byRel, seen));
    }
  }
  return origins;
}

/** Importing and re-exporting both make this file depend on the source. */
const DEPENDENCY_NODES = new Set([
  "ImportDeclaration",
  "ExportNamedDeclaration",
  "ExportAllDeclaration",
]);

/** Files that only forward names; whoever imports through them is checked instead. */
const barrelNames = loadAllow(import.meta.url);

function importedNames(node) {
  const specifiers = node.specifiers ?? [];
  const names = specifiers.map((spec) => (spec.imported ?? spec.local)?.name);
  const isNamedOnly = specifiers.every(
    (spec) => spec.type === "ImportSpecifier" || spec.type === "ExportSpecifier",
  );
  return isNamedOnly && names.length > 0 ? names : [ANY_NAME];
}

export function checkHandlerBoundary(parsedFiles) {
  const errors = [];
  const byRel = new Map(parsedFiles.map(({ rel, program }) => [rel, program]));
  for (const { rel, program } of parsedFiles) {
    if (isHandlerLayer(rel)) {
      continue;
    }
    walkAst(program, (node) => {
      if (!DEPENDENCY_NODES.has(node.type) || !node.source) {
        return;
      }
      if (node.type !== "ImportDeclaration" && barrelNames.has(path.posix.basename(rel))) {
        return;
      }
      const spec = node.source?.value;
      if (typeof spec === "string" && spec.startsWith(".") && /(?:^|\/)api(?:\/|$)/u.test(spec)) {
        errors.push(`${rel}: non-handler layer cannot import handler layer "${spec}"`);
        return;
      }
      const target = importedFile(rel, spec, byRel);
      if (!target) {
        return;
      }
      const handler = importedNames(node)
        .flatMap((name) => definingFiles(target, name, byRel))
        .find(isHandlerLayer);
      if (handler) {
        errors.push(
          `${rel}: non-handler layer cannot import handler layer "${handler}" through "${spec}"`,
        );
      }
    });
  }
  return errors;
}
