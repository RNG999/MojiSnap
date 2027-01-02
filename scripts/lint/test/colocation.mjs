import fs from "node:fs";
import path from "node:path";
import { ROOT_DIR } from "../shared/files.mjs";
import { collectModuleSources, importedFile } from "../shared/imports.mjs";

const CO_LOCATED_TEST_RE = /\.(test|pbt|fuzz)\.(ts|tsx)$/u;
const LAST_DOT_SEGMENT_RE = /\.[^./]+$/u;

/**
 * What a test may sit beside: `sum.pbt.ts` beside `sum.ts`, and `sum.carry.pbt.ts`, the laws of
 * one subject of that module, beside `sum.ts` too.
 */
function sourcesBeside(testPath) {
  const base = testPath.replace(CO_LOCATED_TEST_RE, "");
  return [...new Set([base, base.replace(LAST_DOT_SEGMENT_RE, "")])].flatMap((stem) => [
    `${stem}.ts`,
    `${stem}.tsx`,
  ]);
}

export function checkTestColocation(allFiles, { exists = fs.existsSync } = {}) {
  const errors = [];
  if (exists(path.join(ROOT_DIR, "tests"))) {
    errors.push("tests/: top-level tests/ directory is forbidden (co-locate tests beside sources)");
  }

  for (const full of allFiles) {
    const rel = path.relative(ROOT_DIR, full);
    if (rel.endsWith(".e2e.ts")) {
      errors.push(`${rel}: E2E tests must live under top-level e2e/`);
      continue;
    }

    if (!CO_LOCATED_TEST_RE.test(rel)) {
      continue;
    }
    if (rel.endsWith(".tsx")) {
      errors.push(`${rel}: tests must be .ts files (vitest does not run .tsx tests here)`);
    }
    if (!sourcesBeside(full).some((source) => exists(source))) {
      const base = full.replace(CO_LOCATED_TEST_RE, "");
      errors.push(
        `${rel}: missing co-located implementation file (${path.relative(ROOT_DIR, base)}.ts{,x})`,
      );
    }
  }
  return errors;
}

function runtimeImports({ rel, program }, byRel) {
  return collectModuleSources(program)
    .filter(({ node }) => node.importKind !== "type" && node.exportKind !== "type")
    .map(({ spec }) => importedFile(rel, spec, byRel))
    .filter((target) => target !== undefined);
}

function reaches(test, sources, byRel) {
  const seen = new Set();
  const queue = runtimeImports(test, byRel);
  while (queue.length > 0) {
    const rel = queue.pop();
    if (sources.includes(rel)) {
      return true;
    }
    if (!seen.has(rel)) {
      seen.add(rel);
      queue.push(...runtimeImports(byRel.get(rel), byRel));
    }
  }
  return false;
}

/** A test beside a source it never loads, even through other modules, is not a test of it. */
export function checkTestReachesSource(parsedFiles, parsedTestFiles) {
  const byRel = new Map(parsedFiles.map((file) => [file.rel, file]));
  const errors = [];
  for (const test of parsedTestFiles) {
    const sources = sourcesBeside(test.rel).filter((rel) => byRel.has(rel));
    if (CO_LOCATED_TEST_RE.test(test.rel) && sources.length > 0 && !reaches(test, sources, byRel)) {
      errors.push(
        `${test.rel}: never loads ${sources[0]}, the source it sits beside (test it, or move the test beside what it tests)`,
      );
    }
  }
  return errors;
}
