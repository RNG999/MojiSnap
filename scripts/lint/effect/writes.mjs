import { originOf } from "../shared/globals.mjs";
import { collectWritable, isWritableType, parameterType } from "../shared/mutable.mjs";
import { isModuleLevel } from "../shared/scopes.mjs";
import { collectBindingUses } from "../shared/uses.mjs";

/** A value the function made itself: no parameter, and nothing the module holds (effect/ambient). */
function isOwn(origin) {
  return origin.kind !== "param" && !isModuleLevel(origin);
}

function saysItIsState(origin, types) {
  const annotation = origin.declared && parameterType(origin.declared);
  return annotation !== undefined && annotation !== null && isWritableType(annotation, types);
}

/**
 * The type checker takes a value with readonly properties for one with writable ones (TypeScript
 * Handbook, Object Types, "readonly Properties"), so a type alone keeps no constant from being
 * written to by whoever it is handed to. A write therefore goes through a value the function made,
 * or through a parameter whose type says that it is state: one of the types that can be written
 * to. effect/ambient then keeps what a module holds from being handed to such a parameter.
 */
export function checkWritesReachState(parsedFiles) {
  const { types } = collectWritable(parsedFiles);
  const errors = [];
  for (const { rel, program } of parsedFiles) {
    const written = collectBindingUses(program)
      .filter((use) => use.written && use.path.length > 1)
      .map(({ binding, path }) => ({ origin: originOf(binding), path }));
    for (const { origin, path } of written) {
      if (!isOwn(origin) && origin.kind === "param" && !saysItIsState(origin, types)) {
        errors.push(
          `${rel}: "${path.join(".")}" writes through the parameter "${origin.name}", whose type does not say it is state; a caller could hand it a constant (take a type that can be written to, or return a new value)`,
        );
      }
    }
  }
  return errors;
}
