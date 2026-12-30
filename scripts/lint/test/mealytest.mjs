import fs from "node:fs";
import path from "node:path";
import { walkAst } from "../shared/ast.mjs";
import { ROOT_DIR } from "../shared/files.mjs";

const MEALY_UPDATE_RE = /^update[A-Z]/u;

function returnsTransition(fnNode) {
  const ret = fnNode.returnType?.typeAnnotation;
  return (
    ret?.type === "TSTypeReference" &&
    ret.typeName?.type === "Identifier" &&
    ret.typeName.name === "Transition"
  );
}

function definesMealyUpdate(program) {
  let found = false;
  walkAst(program, (node) => {
    if (
      node.type === "ExportNamedDeclaration" &&
      node.declaration?.type === "FunctionDeclaration" &&
      node.declaration.id?.type === "Identifier" &&
      MEALY_UPDATE_RE.test(node.declaration.id.name) &&
      returnsTransition(node.declaration)
    ) {
      found = true;
    }
  });
  return found;
}

function hasCoLocatedPbt(rel) {
  const base = path.join(ROOT_DIR, path.join(path.dirname(rel), path.parse(rel).name));
  return fs.existsSync(`${base}.pbt.ts`);
}

export function checkMealyTestObligation(parsedFiles) {
  const errors = [];
  for (const { rel, program } of parsedFiles) {
    if (!definesMealyUpdate(program)) {
      continue;
    }
    if (!hasCoLocatedPbt(rel)) {
      errors.push(
        `${rel}: module defines a Mealy update transition but has no co-located .pbt.ts verifying state-machine invariants`,
      );
    }
  }
  return errors;
}
