import { FUNCTION_NODES, walkAst } from "../shared/ast.mjs";
import { importedFile } from "../shared/imports.mjs";
import { forwardsOf, indexReExports, isReExported } from "../shared/reexports.mjs";
import { coLocatedTests, propertyAssertion } from "../shared/tests.mjs";

const UPDATE_NAME_RE = /^update[A-Z]/u;
const PROGRAM_STARTER = "startProgram";
const UPDATE_OPTION = "update";

function returnsTransition(fnNode) {
  const ret = fnNode.returnType?.typeAnnotation;
  return (
    ret?.type === "TSTypeReference" &&
    ret.typeName?.type === "Identifier" &&
    ret.typeName.name === "Transition"
  );
}

function isUpdateTransition(stmt) {
  if (stmt.type !== "ExportNamedDeclaration" || !stmt.declaration) {
    return false;
  }
  const { declaration } = stmt;
  const candidates =
    declaration.type === "VariableDeclaration"
      ? declaration.declarations.map((d) => [d.id?.name, d.init])
      : [[declaration.id?.name, declaration]];
  return candidates.some(
    ([name, fn]) =>
      UPDATE_NAME_RE.test(name ?? "") && FUNCTION_NODES.has(fn?.type) && returnsTransition(fn),
  );
}

function importedAs(program, localName) {
  for (const stmt of program.body) {
    const spec =
      stmt.type === "ImportDeclaration"
        ? stmt.specifiers.find((s) => s.type === "ImportSpecifier" && s.local.name === localName)
        : undefined;
    if (spec) {
      return [stmt.source.value, spec.imported.name];
    }
  }
  return [];
}

function definingFile(rel, name, modules, seen = new Set()) {
  const module = modules.get(rel);
  if (!module || seen.has(`${rel}::${name}`)) {
    return undefined;
  }
  seen.add(`${rel}::${name}`);
  const [[target, targetName] = []] = isReExported(module.forwards, name)
    ? forwardsOf(module.forwards, name)
    : [];
  return target === undefined ? rel : definingFile(target, targetName, modules, seen);
}

/**
 * The update a program is started with is an update transition whatever it is named. One written
 * in place, or reached in a way this cannot follow, is an error: it could not be held to the tests.
 */
function startedUpdates(parsedFiles, errors) {
  const byRel = new Map(parsedFiles.map((file) => [file.rel, file]));
  const modules = new Map(
    parsedFiles.map(({ rel, program }) => [rel, { forwards: indexReExports(rel, program, byRel) }]),
  );
  const files = new Set();
  for (const { rel, program } of parsedFiles) {
    walkAst(program, (node) => {
      if (node.type !== "CallExpression" || node.callee?.name !== PROGRAM_STARTER) {
        return;
      }
      const [options] = node.arguments;
      const update = (options?.properties ?? []).find((p) => p.key?.name === UPDATE_OPTION);
      const [spec, name] =
        update?.value?.type === "Identifier" ? importedAs(program, update.value.name) : [];
      const target = definingFile(importedFile(rel, spec, byRel), name, modules);
      if (target === undefined) {
        errors.push(
          `${rel}: ${PROGRAM_STARTER} must be given { ${UPDATE_OPTION} } as a function imported from src (one written in place cannot be required to have property tests)`,
        );
      } else {
        files.add(target);
      }
    });
  }
  return files;
}

export function checkUpdateTestObligation(parsedFiles, parsedTestFiles) {
  const errors = [];
  const started = startedUpdates(parsedFiles, errors);
  for (const { rel, program } of parsedFiles) {
    if (!started.has(rel) && !program.body.some(isUpdateTransition)) {
      continue;
    }
    if (coLocatedTests(rel, parsedTestFiles, [".pbt.ts"], [propertyAssertion]).length === 0) {
      errors.push(
        `${rel}: module defines an update transition but has no co-located .pbt.ts that imports it and checks a property with fc.assert`,
      );
    }
  }
  return errors;
}
