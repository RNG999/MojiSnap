import { checkAlgebra } from "./algebra.mjs";
import { checkEffects } from "./effects.mjs";
import { SRC_DIR, walkFiles } from "./files.mjs";
import { checkNaming } from "./naming.mjs";
import { checkAppSegments } from "./segments.mjs";
import { checkTestColocation } from "./tests.mjs";

const allFiles = walkFiles(SRC_DIR);
const errors = [
  ...checkAppSegments(),
  ...checkNaming(allFiles),
  ...checkTestColocation(allFiles),
  ...checkEffects(allFiles),
  ...checkAlgebra(allFiles),
];

if (errors.length > 0) {
  console.error("[lint:structure] Structure lint failed:");
  for (const msg of errors) {
    console.error(`  - ${msg}`);
  }
  process.exit(1);
}

console.log(
  "[lint:structure] OK (segments, naming, 1:N tests, effect purity & algebra discipline verified)",
);
