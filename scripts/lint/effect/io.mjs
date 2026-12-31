import { collectModuleSources } from "../shared/imports.mjs";

const ORT_MODULE_RE = /^onnxruntime-/u;

/** The runtime is loaded as the global `ort`, which effect/purity grants file by file. */
export function checkNoDirectIo(parsedFiles) {
  const errors = [];
  for (const { rel, program } of parsedFiles) {
    for (const { spec, node } of collectModuleSources(program)) {
      if (ORT_MODULE_RE.test(spec ?? "") && node.importKind !== "type") {
        errors.push(`${rel}: direct import of "${spec}" is forbidden (use the global ort)`);
      }
    }
  }
  return errors;
}
