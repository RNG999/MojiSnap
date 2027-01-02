import { checkNoTypeCasts } from "./algebra/casts.mjs";
import { checkTypePredicates } from "./soundness/predicates.mjs";
import { checkImmutability } from "./algebra/immutability.mjs";
import { checkNoNullable } from "./algebra/nullable.mjs";
import { checkSumStateModeling } from "./algebra/sumstate.mjs";
import { checkNoSwitch } from "./algebra/switch.mjs";
import { checkNoThrow } from "./algebra/throw.mjs";
import { checkRightAssocFlatMap } from "./effect/assoc.mjs";
import { checkNoRecursionInGen, checkReplayableGen } from "./effect/replay.mjs";
import { checkResumedOnce } from "./effect/resume.mjs";
import { checkHandlerBoundary } from "./effect/boundary.mjs";
import { checkTypedChannels } from "./effect/channels.mjs";
import { checkNoDiscardedEffects } from "./effect/discard.mjs";
import { checkFreerEncapsulation } from "./effect/encapsulation.mjs";
import { checkEntrypointImports } from "./effect/entryimports.mjs";
import { checkContentEntrypointBoundary } from "./effect/entrypoint.mjs";
import { checkCallableDiscovery } from "./effect/callable.mjs";
import { checkExternalTypes } from "./effect/externaltypes.mjs";
import { checkInterpreterBoundary } from "./effect/interpreter.mjs";
import { checkEffectPurity } from "./effect/purity.mjs";
import { checkAmbientAuthority } from "./effect/ambient.mjs";
import { checkWritesGoThroughState } from "./effect/writes.mjs";
import { checkInferredOperations } from "./effect/inferred.mjs";
import { checkEffectSignatures } from "./effect/signature.mjs";
import { checkUnusedEffects } from "./effect/unused.mjs";
import { checkWiringBoundary } from "./effect/wiring.mjs";
import { checkDirectoryDirection } from "./fsd/direction.mjs";
import { checkAppSegments } from "./fsd/segments.mjs";
import { checkRuleNames } from "./meta/names.mjs";
import { checkProofs } from "./meta/proofs.mjs";
import { checkRuleRegistration } from "./meta/registration.mjs";
import { checkRoutes } from "./meta/routes.mjs";
import { checkMetaLint } from "./meta/rules.mjs";
import { checkRuleValues } from "./meta/values.mjs";
import { checkModuleCohesion } from "./module/cohesion.mjs";
import { checkReachableModules } from "./module/deadcode.mjs";
import { checkNoHomonymTypes } from "./module/homonym.mjs";
import { checkNaming } from "./module/naming.mjs";
import { checkFunctionVerbs } from "./module/verbs.mjs";
import { checkViewCallbacks } from "./react/callbacks.mjs";
import { checkNoReactHooks } from "./react/hooks.mjs";
import { checkJsxProjection } from "./react/jsx.mjs";
import { checkWiredViews } from "./react/wired.mjs";
import { checkChromeApiAllowlist } from "./security/chrome.mjs";
import { checkNoDataEgress } from "./security/privacy.mjs";
import { checkNoRawHtmlInjection } from "./security/xss.mjs";
import { parseE2eFiles, parseFiles, parseTestFiles } from "./shared/ast.mjs";
import { SRC_DIR, walkFiles } from "./shared/files.mjs";
import { checkNoAliases } from "./soundness/alias.mjs";
import { checkImportContainment } from "./soundness/containment.mjs";
import { checkSourceFileTypes } from "./soundness/filetype.mjs";
import { checkAriaAttributes } from "./style/aria.mjs";
import { checkUiPrimitives } from "./style/primitives.mjs";
import { checkStyleTokens } from "./style/tokens.mjs";
import { checkTestColocation, checkTestReachesSource } from "./test/colocation.mjs";
import { checkTestImports } from "./test/imports.mjs";
import { checkUpdateTestObligation } from "./test/update.mjs";
import { checkAwaitedProperties } from "./test/unawaited.mjs";
import { checkTestVisibility } from "./test/visibility.mjs";
import { checkWireTestObligation } from "./test/wire.mjs";

const allFiles = walkFiles(SRC_DIR);
const parsedFiles = parseFiles(allFiles);
const parsedTestFiles = parseTestFiles(allFiles);
const parsedE2eFiles = parseE2eFiles();

const errors = [
  ...checkMetaLint(allFiles),
  ...checkRuleRegistration(),
  ...checkProofs(),
  ...(await checkRoutes()),
  ...(await checkRuleValues()),
  ...checkRuleNames(parsedFiles, parsedTestFiles, allFiles),
  ...checkSourceFileTypes(allFiles),
  ...checkImportContainment(parsedFiles),
  ...checkAppSegments(),
  ...checkNaming(allFiles),
  ...checkFunctionVerbs(parsedFiles, parsedTestFiles),
  ...checkNoHomonymTypes(parsedFiles),
  ...checkNoAliases(parsedFiles),
  ...checkModuleCohesion(parsedFiles),
  ...checkDirectoryDirection(parsedFiles),
  ...checkReachableModules(parsedFiles, parsedTestFiles),
  ...checkTestColocation(allFiles),
  ...checkTestReachesSource(parsedFiles, parsedTestFiles),
  ...checkTestImports(parsedFiles),
  ...checkAwaitedProperties(parsedTestFiles),
  ...checkTestVisibility(parsedFiles, parsedTestFiles),
  ...checkWireTestObligation(parsedFiles, parsedTestFiles),
  ...checkUpdateTestObligation(parsedFiles, parsedTestFiles),
  ...checkHandlerBoundary(parsedFiles),
  ...checkTypedChannels(parsedFiles),
  ...checkChromeApiAllowlist(parsedFiles),
  ...checkNoDataEgress(parsedFiles),
  ...checkEffectPurity(parsedFiles),
  ...checkAmbientAuthority(parsedFiles),
  ...checkWritesGoThroughState(parsedFiles),
  ...checkExternalTypes(parsedFiles),
  ...checkCallableDiscovery(parsedFiles),
  ...checkFreerEncapsulation(parsedFiles),
  ...checkNoDiscardedEffects(parsedFiles),
  ...checkEffectSignatures(parsedFiles),
  ...checkInferredOperations(parsedFiles),
  ...checkRightAssocFlatMap(parsedFiles),
  ...checkReplayableGen(parsedFiles),
  ...checkNoRecursionInGen(parsedFiles),
  ...checkResumedOnce(parsedFiles),
  ...checkInterpreterBoundary(parsedFiles),
  ...checkContentEntrypointBoundary(parsedFiles),
  ...checkEntrypointImports(parsedFiles),
  ...checkWiringBoundary(parsedFiles),
  ...checkNoRawHtmlInjection(parsedFiles),
  ...checkUnusedEffects(parsedFiles),
  ...checkNoSwitch(parsedFiles),
  ...checkSumStateModeling(parsedFiles),
  ...checkNoThrow(parsedFiles),
  ...checkNoNullable(parsedFiles),
  ...checkNoReactHooks(parsedFiles),
  ...checkViewCallbacks(parsedFiles),
  ...checkWiredViews(parsedFiles),
  ...checkJsxProjection(parsedFiles),
  ...checkTypePredicates(parsedFiles, parsedTestFiles),
  ...checkNoTypeCasts(parsedFiles),
  ...checkNoTypeCasts(parsedTestFiles),
  ...checkNoTypeCasts(parsedE2eFiles),
  ...checkImmutability(parsedFiles),
  ...checkStyleTokens(parsedFiles),
  ...checkAriaAttributes(parsedFiles),
  ...checkUiPrimitives(parsedFiles),
];

if (errors.length > 0) {
  console.error("[lint:structure] Structure lint failed:");
  for (const msg of errors) {
    console.error(`  - ${msg}`);
  }
  process.exit(1);
}

console.log(
  "[lint:structure] OK (meta, soundness, fsd, module, test, effect, security, algebra, react & style checks verified)",
);
