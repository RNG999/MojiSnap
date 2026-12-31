import { collectReferences, walkAst } from "../shared/ast.mjs";
import { createExceptionFilter } from "../shared/config.mjs";

const reportWithExceptions = createExceptionFilter(import.meta.url);
const INTERPRETER_NAMES = ["interpretAsync", "interpretSync", "startProgram"];

function boundNames(pattern) {
  const names = [];
  walkAst(pattern, (node) => {
    if (node.type === "Identifier") {
      names.push(node.name);
    }
  });
  return names;
}

function declared(stmt) {
  if (stmt?.type === "VariableDeclaration") {
    return stmt.declarations.map((d) => ({ names: boundNames(d.id), body: d.init }));
  }
  return stmt?.id ? [{ names: [stmt.id.name], body: stmt }] : [];
}

function topLevelBindings(program) {
  const bindings = [];
  const exported = new Set();
  for (const stmt of program.body) {
    const inner = stmt.type === "ExportNamedDeclaration" ? stmt.declaration : stmt;
    const found = declared(inner).map((binding) => ({
      ...binding,
      uses: new Set(collectReferences(binding.body).map((ref) => ref.name)),
    }));
    bindings.push(...found);
    if (stmt.type === "ExportNamedDeclaration" && !stmt.source) {
      for (const name of [
        ...found.flatMap((binding) => binding.names),
        ...stmt.specifiers.map((spec) => spec.local.name),
      ]) {
        exported.add(name);
      }
    }
  }
  return { bindings, exported };
}

function markRunners({ bindings, exported, own }, everywhere) {
  let grew = false;
  for (const { names, uses } of bindings) {
    const through = [...uses].find((name) => own.has(name) || everywhere.has(name));
    if (through === undefined || names.every((name) => own.has(name))) {
      continue;
    }
    for (const name of names) {
      own.set(name, through);
    }
    for (const name of names.filter((bound) => exported.has(bound))) {
      everywhere.set(name, through);
    }
    grew = true;
  }
  return grew;
}

/** A binding that uses something that runs programs runs programs too, and so does what uses it. */
function runners(parsedFiles) {
  const everywhere = new Map(INTERPRETER_NAMES.map((name) => [name, name]));
  const files = parsedFiles.map(({ rel, program }) => ({
    rel,
    ...topLevelBindings(program),
    own: new Map(),
  }));
  while (files.filter((file) => markRunners(file, everywhere)).length > 0) {
    // Repeats until no file gains a runner.
  }
  return { everywhere, ownByRel: new Map(files.map(({ rel, own }) => [rel, own])) };
}

export function checkInterpreterBoundary(parsedFiles) {
  const errors = [];
  const { everywhere, ownByRel } = runners(parsedFiles);
  for (const { rel, program } of parsedFiles) {
    const fileErrors = [];
    for (const { name } of collectReferences(program)) {
      const through = everywhere.get(name);
      if (through === undefined || ownByRel.get(rel).has(name)) {
        continue;
      }
      const why = through === name ? "" : ` (it runs programs: it uses ${through})`;
      fileErrors.push({
        kind: name,
        message: `${rel}: using ${name} is only allowed where effect/interpreter.toml lists it${why}`,
      });
    }
    reportWithExceptions(rel, fileErrors, errors);
  }
  return errors;
}
