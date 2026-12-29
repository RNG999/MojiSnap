import { checkNoTypeCasts } from "./algebra/casts.mjs";
import { checkNoReactHooks } from "./algebra/hooks.mjs";
import { checkImmutability } from "./algebra/immutability.mjs";
import { checkAlgebraTypes } from "./algebra/types.mjs";
import { checkEffectPurity } from "./effect/purity.mjs";
import { checkUnusedEffects } from "./effect/unused.mjs";
import { checkNaming } from "./fsd/naming.mjs";
import { checkAppSegments } from "./fsd/segments.mjs";
import { parseSourceFiles } from "./shared/ast.mjs";
import { SRC_DIR, walkFiles } from "./shared/files.mjs";
import { checkStyleTokens } from "./style/tokens.mjs";
import { checkTestColocation } from "./test/colocation.mjs";
import { checkTestImports } from "./test/imports.mjs";

const allFiles = walkFiles(SRC_DIR);
const parsedFiles = parseSourceFiles(allFiles);

const errors = [
  ...checkAppSegments(),
  ...checkNaming(allFiles),
  ...checkTestColocation(allFiles),
  ...checkTestImports(parsedFiles),
  ...checkEffectPurity(parsedFiles),
  ...checkUnusedEffects(parsedFiles),
  ...checkAlgebraTypes(parsedFiles),
  ...checkNoReactHooks(parsedFiles),
  ...checkNoTypeCasts(parsedFiles),
  ...checkImmutability(parsedFiles),
  ...checkStyleTokens(parsedFiles),
];

if (errors.length > 0) {
  console.error("[lint:structure] Structure lint failed:");
  for (const msg of errors) {
    console.error(`  - ${msg}`);
  }
  process.exit(1);
}

console.log("[lint:structure] OK (fsd, test, effect, algebra & style checks verified)");
