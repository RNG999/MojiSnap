import { ENTRYPOINTS_DIR } from "./files.mjs";
import { importedFile } from "./imports.mjs";

function collectImportNames(stmt) {
  const names = new Set();
  if (stmt.specifiers.length === 0) {
    names.add("*");
    return names;
  }
  for (const spec of stmt.specifiers) {
    if (spec.type === "ImportSpecifier") {
      names.add(spec.imported.name);
    } else if (spec.type === "ImportDefaultSpecifier") {
      names.add("default");
    } else if (spec.type === "ImportNamespaceSpecifier") {
      names.add("*");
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
  const reExports = new Map();
  const starReExports = new Set();
  const valueExports = new Map();

  for (const stmt of program.body) {
    if (stmt.type === "ImportDeclaration") {
      const target = importedFile(rel, stmt.source?.value, byRel);
      if (target) {
        imports.push({ target, names: collectImportNames(stmt) });
      }
    } else if (stmt.type === "ExportNamedDeclaration") {
      handleExportNamed(stmt, rel, byRel, reExports, valueExports);
    } else if (stmt.type === "ExportAllDeclaration") {
      const target = importedFile(rel, stmt.source?.value, byRel);
      if (target) {
        starReExports.add(target);
      }
    } else if (stmt.type === "ExportDefaultDeclaration") {
      valueExports.set("default", stmt);
    }
  }
  return { imports, reExports, starReExports, valueExports };
}

function handleExportNamed(stmt, rel, byRel, reExports, valueExports) {
  if (stmt.source) {
    const target = importedFile(rel, stmt.source.value, byRel);
    if (!target) {
      return;
    }
    for (const spec of stmt.specifiers) {
      reExports.set(spec.exported.name, { target, localName: spec.local.name });
    }
    return;
  }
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
  if (name === "*") {
    for (const { target, localName } of info.reExports.values()) {
      enqueueSymbol(reached, queue, target, localName);
    }
    for (const target of info.starReExports) {
      enqueueSymbol(reached, queue, target, "*");
    }
    return false;
  }
  const forwarded = info.reExports.get(name);
  if (forwarded) {
    enqueueSymbol(reached, queue, forwarded.target, forwarded.localName);
    return true;
  }
  for (const target of info.starReExports) {
    enqueueSymbol(reached, queue, target, name);
  }
  return false;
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
      enqueueSymbol(reached, queue, rel, "*");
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
