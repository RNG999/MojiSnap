import { walkAst } from "../shared/ast.mjs";
import { loadExceptionSet } from "../shared/config.mjs";

const ALLOWED_THROW_FILES = loadExceptionSet(import.meta.url);

export function checkNoThrow(parsedFiles) {
  const errors = [];
  for (const { rel, program } of parsedFiles) {
    if (ALLOWED_THROW_FILES.has(rel)) {
      continue;
    }
    walkAst(program, (node) => {
      if (node.type === "ThrowStatement") {
        errors.push(`${rel}: throw は禁止です（Result<T, E> を返してください）`);
      }
    });
  }
  return errors;
}
