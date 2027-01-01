import { collectReferences } from "../shared/ast.mjs";
import { HANDLER_SEGMENTS as SHELL_SEGMENTS } from "../shared/files.mjs";
const FREER_CONSTRUCTORS = new Set([
  "pure",
  "perform",
  "bind",
  "substFree",
  "composeWire",
  "createWire",
]);
const PERFORM_WRAPPER_RE = /^[a-z]+Perform$/u;

function isFreerConstructor(name) {
  return FREER_CONSTRUCTORS.has(name) || PERFORM_WRAPPER_RE.test(name);
}

function isShellLayer(rel) {
  return rel.split("/").some((part) => SHELL_SEGMENTS.has(part));
}

export function checkWiringBoundary(parsedFiles) {
  const errors = [];
  for (const { rel, program } of parsedFiles) {
    if (!isShellLayer(rel)) {
      continue;
    }
    for (const { name } of collectReferences(program)) {
      if (isFreerConstructor(name)) {
        errors.push(
          `${rel}: handler/shell layer cannot construct Freer trees with "${name}" (build programs in model/)`,
        );
      }
    }
  }
  return errors;
}
