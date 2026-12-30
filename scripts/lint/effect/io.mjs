import { createExceptionFilter } from "../shared/config.mjs";
import { collectGlobalUses, UNKNOWN } from "../shared/globals.mjs";
import { collectModuleSources } from "../shared/imports.mjs";

const reportWithExceptions = createExceptionFilter(import.meta.url);
const ORT_MODULE_RE = /^onnxruntime-/u;
const HINT = "is forbidden (route through Effect / Cmd / api)";

/** The kind of I/O a global path performs, as written in io.toml. */
function ioKind([root, member]) {
  if (root === "chrome" || root === "ort" || root === "fetch") {
    return root;
  }
  if (root === "navigator" && (member === "storage" || member === UNKNOWN || !member)) {
    return "navigator.storage";
  }
  return undefined;
}

export function checkNoDirectIo(parsedFiles) {
  const errors = [];
  for (const { rel, program } of parsedFiles) {
    const fileErrors = [];
    for (const { path, role } of collectGlobalUses(program)) {
      const kind = role === "typeof" ? undefined : ioKind(path);
      if (kind) {
        fileErrors.push({ kind, message: `${rel}: direct ${kind} use ${HINT}` });
      }
    }
    for (const { spec, node } of collectModuleSources(program)) {
      if (ORT_MODULE_RE.test(spec ?? "") && node.importKind !== "type") {
        fileErrors.push({ kind: spec, message: `${rel}: direct import of "${spec}" ${HINT}` });
      }
    }
    reportWithExceptions(rel, fileErrors, errors);
  }
  return errors;
}
