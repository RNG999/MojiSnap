import fs from "node:fs";
import path from "node:path";
import { walkAst } from "../shared/ast.mjs";
import { ROOT_DIR } from "../shared/files.mjs";

const WIRE_BUILDERS = new Set(["createWire", "composeWire"]);

function definesWire(program) {
  let found = false;
  walkAst(program, (node) => {
    if (
      node.type === "CallExpression" &&
      node.callee?.type === "Identifier" &&
      WIRE_BUILDERS.has(node.callee.name)
    ) {
      found = true;
    }
    if (
      node.type === "TSTypeReference" &&
      node.typeName?.type === "Identifier" &&
      node.typeName.name === "Wire"
    ) {
      found = true;
    }
  });
  return found;
}

function hasCoLocatedTest(rel) {
  const base = path.join(ROOT_DIR, path.join(path.dirname(rel), path.parse(rel).name));
  return fs.existsSync(`${base}.test.ts`) || fs.existsSync(`${base}.pbt.ts`);
}

export function checkWireTestObligation(parsedFiles) {
  const errors = [];
  for (const { rel, program } of parsedFiles) {
    if (!definesWire(program)) {
      continue;
    }
    if (!hasCoLocatedTest(rel)) {
      errors.push(
        `${rel}: module defines a Wire but has no co-located .test.ts or .pbt.ts verifying its behavior/laws`,
      );
    }
  }
  return errors;
}
