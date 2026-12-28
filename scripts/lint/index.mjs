import { checkAlgebra } from "./ast/algebra.mjs";
import { checkEffects } from "./ast/effects.mjs";
import { parseSourceFiles } from "./ast/parse.mjs";
import { SRC_DIR, walkFiles } from "./fs/files.mjs";
import { checkNaming } from "./fs/naming.mjs";
import { checkAppSegments } from "./fs/segments.mjs";
import { checkTestColocation } from "./fs/tests.mjs";

const allFiles = walkFiles(SRC_DIR);
const parsedFiles = parseSourceFiles(allFiles);

const errors = [
  ...checkAppSegments(),
  ...checkNaming(allFiles),
  ...checkTestColocation(allFiles),
  ...checkEffects(parsedFiles),
  ...checkAlgebra(parsedFiles),
];

if (errors.length > 0) {
  console.error("[lint:structure] Structure lint failed:");
  for (const msg of errors) {
    console.error(`  - ${msg}`);
  }
  process.exit(1);
}

console.log("[lint:structure] OK (fs structure & oxc-parser AST checks verified)");
