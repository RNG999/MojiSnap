import { createExceptionFilter } from "../shared/config.mjs";
import { collectGlobalUses, UNKNOWN } from "../shared/globals.mjs";
import { collectModuleSources } from "../shared/imports.mjs";

const reportWithExceptions = createExceptionFilter(import.meta.url);
const ORT_MODULE_RE = /^onnxruntime-/u;
const HINT = "is forbidden (route through Effect / Cmd / api)";

function describeIo([root, member]) {
  if (root === "chrome" || root === "ort") {
    return `direct ${root}.* call`;
  }
  if (root === "fetch") {
    return "direct fetch() call";
  }
  if (root === "navigator" && (member === "storage" || member === UNKNOWN || !member)) {
    return "direct navigator.storage call";
  }
  return undefined;
}

export function checkNoDirectIo(parsedFiles) {
  const errors = [];
  for (const { rel, program } of parsedFiles) {
    const fileErrors = [];
    for (const { path, role } of collectGlobalUses(program)) {
      const io = role === "typeof" ? undefined : describeIo(path);
      if (io) {
        fileErrors.push(`${rel}: ${io} ${HINT}`);
      }
    }
    for (const { spec, node } of collectModuleSources(program)) {
      if (ORT_MODULE_RE.test(spec ?? "") && node.importKind !== "type") {
        fileErrors.push(`${rel}: direct import of "${spec}" ${HINT}`);
      }
    }
    reportWithExceptions(rel, fileErrors, errors);
  }
  return errors;
}
