import { ENTRYPOINTS_DIR } from "./files.mjs";
import { importedFile } from "./imports.mjs";
import { EVERY_NAME, forwardsOf, indexReExports, isReExported } from "./reexports.mjs";

function collectImportNames(stmt) {
  const names = new Set();
  if (stmt.specifiers.length === 0) {
    names.add(EVERY_NAME);
    return names;
  }
  for (const spec of stmt.specifiers) {
    if (spec.type === "ImportSpecifier") {
      names.add(spec.imported.name);
    } else if (spec.type === "ImportDefaultSpecifier") {
      names.add("default");
    } else if (spec.type === "ImportNamespaceSpecifier") {
      names.add(EVERY_NAME);
    }
  }
  return names;
}

function collectDeclaredValueExports(stmt, valueExports) {
  const decl = stmt.declaration;
  if (decl.type === "VariableDeclaration") {
    for (const v of decl.declarations) {
      if (v.id?.name) {
        valueExports.set(v.id.name, stmt);
      }
    }
    return;
  }
  if ((decl.type === "FunctionDeclaration" || decl.type === "ClassDeclaration") && decl.id?.name) {
    valueExports.set(decl.id.name, stmt);
  }
}

function extractModuleInfo(rel, program, byRel) {
  const imports = [];
  const valueExports = new Map();

  for (const stmt of program.body) {
    if (stmt.type === "ImportDeclaration") {
      const target = importedFile(rel, stmt.source?.value, byRel);
      if (target) {
        imports.push({ target, names: collectImportNames(stmt) });
      }
    } else if (stmt.type === "ExportNamedDeclaration" && !stmt.source) {
      handleExportNamed(stmt, valueExports);
    } else if (stmt.type === "ExportDefaultDeclaration") {
      valueExports.set("default", stmt);
    }
  }
  return { imports, forwards: indexReExports(rel, program, byRel), valueExports };
}

function handleExportNamed(stmt, valueExports) {
  if (stmt.exportKind === "type") {
    return;
  }
  if (stmt.declaration) {
    collectDeclaredValueExports(stmt, valueExports);
    return;
  }
  for (const spec of stmt.specifiers) {
    if (spec.exportKind !== "type") {
      valueExports.set(spec.exported.name, stmt);
    }
  }
}

function enqueueSymbol(reached, queue, rel, name) {
  let set = reached.get(rel);
  if (!set) {
    set = new Set();
    reached.set(rel, set);
  }
  if (!set.has(name)) {
    set.add(name);
    queue.push([rel, name]);
  }
}

function propagateBarrel(info, name, reached, queue) {
  for (const [target, targetName] of forwardsOf(info.forwards, name)) {
    enqueueSymbol(reached, queue, target, targetName);
  }
  return name !== EVERY_NAME && isReExported(info.forwards, name);
}

function propagateModuleImports(info, reached, queue) {
  for (const { target, names } of info.imports) {
    for (const name of names) {
      enqueueSymbol(reached, queue, target, name);
    }
  }
}

function computeProductionReachability(parsedFiles, infos) {
  const reached = new Map();
  const activated = new Set();
  const queue = [];

  for (const { rel } of parsedFiles) {
    if (rel.startsWith(ENTRYPOINTS_DIR)) {
      enqueueSymbol(reached, queue, rel, EVERY_NAME);
    }
  }

  while (queue.length > 0) {
    const [rel, name] = queue.shift();
    const info = infos.get(rel);
    if (!info) {
      continue;
    }
    const wasPureReExport = propagateBarrel(info, name, reached, queue);
    if (!wasPureReExport && !activated.has(rel)) {
      activated.add(rel);
      propagateModuleImports(info, reached, queue);
    }
  }
  return { reached, activated };
}

function collectAllReferences(reached, infos, parsedTestFiles, byRel) {
  const allRefs = new Map();
  const queue = [];
  for (const [rel, names] of reached.entries()) {
    for (const name of names) {
      enqueueSymbol(allRefs, queue, rel, name);
    }
  }
  for (const { rel, program } of parsedTestFiles) {
    const testInfo = extractModuleInfo(rel, program, byRel);
    propagateModuleImports(testInfo, allRefs, queue);
  }
  while (queue.length > 0) {
    const [rel, name] = queue.shift();
    const info = infos.get(rel);
    if (info) {
      propagateBarrel(info, name, allRefs, queue);
    }
  }
  return allRefs;
}

/**
 * Who uses each exported value. `byProduction` holds the names reached from the entrypoints,
 * `byAnyone` adds the names that only tests import; `valueExports` maps a name to the statement
 * that exports it.
 */
export function collectExportUsage(parsedFiles, parsedTestFiles) {
  const byRel = new Map(parsedFiles.map((f) => [f.rel, f]));
  const infos = new Map(
    parsedFiles.map(({ rel, program }) => [rel, extractModuleInfo(rel, program, byRel)]),
  );
  const { reached, activated } = computeProductionReachability(parsedFiles, infos);
  const byAnyone = collectAllReferences(reached, infos, parsedTestFiles, byRel);
  return { infos, activated, byProduction: reached, byAnyone };
}
