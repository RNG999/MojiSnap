import { walkAst } from "../shared/ast.mjs";
import { ENTRYPOINTS_DIR } from "../shared/files.mjs";
import { collectExportUsage } from "../shared/usage.mjs";

const MARK_RE = /@visibleForTesting\b/u;

/** The doc comment directly above a statement: no other statement sits between the two. */
function docCommentOf(stmt, program, comments) {
  const previous = program.body.findLast((other) => other.end <= stmt.start);
  return comments.findLast(
    (comment) =>
      comment.type === "Block" &&
      comment.value.startsWith("*") &&
      comment.end <= stmt.start &&
      (previous === undefined || comment.start >= previous.end),
  );
}

function isMarked(stmt, program, comments) {
  const doc = docCommentOf(stmt, program, comments);
  return doc !== undefined && MARK_RE.test(doc.value);
}

const BINDING_TYPES = new Set(["VariableDeclarator", "FunctionDeclaration", "ClassDeclaration"]);

/** True when the file itself uses the name, apart from declaring and exporting it. */
function isUsedInFile(name, program) {
  const declarations = new Set();
  walkAst(program, (node) => {
    if (BINDING_TYPES.has(node.type)) {
      declarations.add(node.id);
    } else if (node.type === "ExportSpecifier") {
      declarations.add(node.local).add(node.exported);
    }
  });
  let isUsed = false;
  walkAst(program, (node) => {
    if (node.type === "Identifier" && node.name === name && !declarations.has(node)) {
      isUsed = true;
    }
  });
  return isUsed;
}

function checkExport({ rel, name, stmt, program, comments, isUsedByProduction, isUsedByTests }) {
  const marked = isMarked(stmt, program, comments);
  if (isUsedByProduction) {
    return marked
      ? [`${rel}: "${name}" is marked @visibleForTesting but production code imports it`]
      : [];
  }
  if (!isUsedByTests) {
    return [];
  }
  if (!isUsedInFile(name, program)) {
    return [
      `${rel}: "${name}" is used by tests only; production code never runs it (delete it, or move it beside the tests)`,
    ];
  }
  return marked
    ? []
    : [
        `${rel}: "${name}" is exported for tests only; mark it with /** @visibleForTesting */ or test it through its callers`,
      ];
}

/**
 * An export that only tests import widens the module for the tests' sake. It has to say so with
 * `@visibleForTesting`, and the mark is wrong as soon as production code imports the name.
 */
export function checkTestVisibility(parsedFiles, parsedTestFiles) {
  const errors = [];
  const { infos, activated, byProduction, byAnyone } = collectExportUsage(
    parsedFiles,
    parsedTestFiles,
  );
  for (const { rel, program, comments = [] } of parsedFiles) {
    if (rel.startsWith(ENTRYPOINTS_DIR) || !activated.has(rel)) {
      continue;
    }
    const production = byProduction.get(rel) ?? new Set();
    const anyone = byAnyone.get(rel) ?? new Set();
    for (const [name, stmt] of infos.get(rel).valueExports) {
      errors.push(
        ...checkExport({
          rel,
          name,
          stmt,
          program,
          comments,
          isUsedByProduction: production.has(name) || production.has("*"),
          isUsedByTests: anyone.has(name) || anyone.has("*"),
        }),
      );
    }
  }
  return errors;
}
