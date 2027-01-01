import { walkAst } from "../shared/ast.mjs";
import { createExceptionFilter } from "../shared/config.mjs";

const reportWithExceptions = createExceptionFilter(import.meta.url);

/**
 * The compiler takes a written `x is T` on trust: `(x): x is T => true` gives any value the type.
 * A predicate it infers, or one a guard combinator returns, it has checked. So a written one is
 * part of what every type rests on, and only the files the .toml lists may hold one.
 */
export function checkTypePredicates(parsedFiles, parsedTestFiles) {
  const errors = [];
  for (const { rel, program } of [...parsedFiles, ...parsedTestFiles]) {
    const fileErrors = [];
    walkAst(program, (node) => {
      if ("body" in node && node.returnType?.typeAnnotation?.type === "TSTypePredicate") {
        fileErrors.push({
          kind: "type predicate",
          message: `${rel}: a written type predicate is forbidden (nothing checks it against the body; drop the annotation so that the compiler infers it, or compose the guards of shared/lib/guard and shared/model)`,
        });
      }
    });
    reportWithExceptions(rel, fileErrors, errors);
  }
  return errors;
}
