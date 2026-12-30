import { collectModuleSources } from "../shared/imports.mjs";

const TEST_MODULE_RE = /\.(test|pbt|fuzz|e2e)(?:\.[cm]?[jt]sx?)?(?:[?#].*)?$/u;

export function checkTestImports(parsedFiles) {
  const errors = [];
  for (const { rel, program } of parsedFiles) {
    for (const { spec } of collectModuleSources(program)) {
      if (spec !== undefined && TEST_MODULE_RE.test(spec)) {
        errors.push(`${rel}: production code cannot import test module "${spec}"`);
      }
    }
  }
  return errors;
}
