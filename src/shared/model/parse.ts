import { isRecord, isString } from "../lib/guard";
import type { Kinded } from "./effect";
import { just, nothing, type Maybe } from "./maybe";

/** One guard per field of a variant, so that a field nobody checks does not compile. */
type FieldGuards<V> = {
  readonly [F in Exclude<keyof V, "kind">]-?: (value: unknown) => value is V[F];
};

/** The guards of every variant of a union, keyed by `kind`. */
export type VariantGuards<U extends Kinded> = {
  readonly [K in U["kind"]]: FieldGuards<Extract<U, { readonly kind: K }>>;
};

/**
 * Turns a value from outside the type system (a runtime message, storage) into a variant of `U`,
 * or nothing() if its `kind` is unknown or a field fails its guard.
 */
export function parseKinded<U extends Kinded>(raw: unknown, guards: VariantGuards<U>): Maybe<U> {
  if (!isRecord(raw)) {
    return nothing();
  }
  const kind = raw["kind"];
  if (!isString(kind) || !Object.hasOwn(guards, kind)) {
    return nothing();
  }
  const fieldGuards: Readonly<Record<string, (value: unknown) => boolean>> =
    guards[kind as U["kind"]];
  const isValid = Object.entries(fieldGuards).every(([name, guard]) => guard(raw[name]));
  return isValid ? just(raw as U) : nothing();
}

/** A guard for a union of variants, for a place that needs a yes or no and not the parsed value. */
export function isKinded<U extends Kinded>(guards: VariantGuards<U>) {
  return (raw: unknown): raw is U => parseKinded(raw, guards).kind === "just";
}

/** A guard for a record without a `kind`, given the guard of each of its fields. */
export function isRecordOf<T>(guards: {
  readonly [F in keyof T]-?: (value: unknown) => value is T[F];
}) {
  const fieldGuards: Readonly<Record<string, (value: unknown) => boolean>> = guards;
  return (raw: unknown): raw is T =>
    isRecord(raw) && Object.entries(fieldGuards).every(([name, guard]) => guard(raw[name]));
}
