import path from "node:path";
import { walkAst } from "../shared/ast.mjs";
import { loadAllow } from "../shared/config.mjs";
import { HANDLER_SEGMENTS } from "../shared/files.mjs";
import { importedFile, STATIC_SOURCE_NODES } from "../shared/imports.mjs";
import { EVERY_NAME, forwardsOf, indexReExports } from "../shared/reexports.mjs";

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

function definingFiles(rel, name, modules, seen = new Set()) {
  const key = `${rel}::${name}`;
  const module = modules.get(rel);
  if (seen.has(key) || !module) {
    return [];
  }
  seen.add(key);
  const declares =
    name === EVERY_NAME || module.body.some((stmt) => declaredNames(stmt).includes(name));
  return [
    ...(declares ? [rel] : []),
    ...forwardsOf(module.forwards, name).flatMap(([target, targetName]) =>
      definingFiles(target, targetName, modules, seen),
    ),
  ];
}

const barrelNames = loadAllow(import.meta.url);

function importedNames(node) {
  const specifiers = node.specifiers ?? [];
  const names = specifiers.map((spec) => (spec.imported ?? spec.local)?.name);
  const isNamedOnly = specifiers.every(
    (spec) => spec.type === "ImportSpecifier" || spec.type === "ExportSpecifier",
  );
  return isNamedOnly && names.length > 0 ? names : [EVERY_NAME];
}

export function checkHandlerBoundary(parsedFiles) {
  const errors = [];
  const byRel = new Map(parsedFiles.map(({ rel, program }) => [rel, program]));
  const modules = new Map(
    parsedFiles.map(({ rel, program }) => [
      rel,
      { body: program.body, forwards: indexReExports(rel, program, byRel) },
    ]),
  );
  for (const { rel, program } of parsedFiles) {
    if (isHandlerLayer(rel)) {
      continue;
    }
    walkAst(program, (node) => {
      if (!STATIC_SOURCE_NODES.has(node.type) || !node.source) {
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
        .flatMap((name) => definingFiles(target, name, modules))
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
