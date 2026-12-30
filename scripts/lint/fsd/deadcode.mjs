import { ENTRYPOINTS_DIR } from "../shared/files.mjs";
import { collectExportUsage } from "../shared/usage.mjs";

export function checkReachableModules(parsedFiles, parsedTestFiles = []) {
  const errors = [];
  const { infos, activated, byProduction, byAnyone } = collectExportUsage(
    parsedFiles,
    parsedTestFiles,
  );

  for (const { rel } of parsedFiles) {
    if (!byProduction.has(rel)) {
      errors.push(`${rel}: unreachable module from ${ENTRYPOINTS_DIR} (dead code)`);
      continue;
    }
    if (rel.startsWith(ENTRYPOINTS_DIR) || !activated.has(rel)) {
      continue;
    }
    const used = byAnyone.get(rel) ?? new Set();
    if (used.has("*")) {
      continue;
    }
    for (const name of infos.get(rel).valueExports.keys()) {
      if (!used.has(name)) {
        errors.push(`${rel}: unused exported value "${name}" (dead code)`);
      }
    }
  }
  return errors;
}
