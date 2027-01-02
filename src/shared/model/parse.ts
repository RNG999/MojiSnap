import { isRecord, isString } from "../lib/guard";
import type { Kinded } from "./signature";
import { just, nothing, type Maybe } from "./maybe";

/** One guard per field of a variant, so that a field nobody checks does not compile. */
type FieldGuards<V> = {
  readonly [F in Exclude<keyof V, "kind">]-?: (value: unknown) => value is V[F];
};

export type KindGuards<U extends Kinded> = {
  readonly [K in U["kind"]]: FieldGuards<Extract<U, { readonly kind: K }>>;
};

export function parseKind<U extends Kinded>(raw: unknown, guards: KindGuards<U>): Maybe<U> {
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

export function isKindOf<U extends Kinded>(guards: KindGuards<U>) {
  return (raw: unknown): raw is U => parseKind(raw, guards).kind === "just";
}

export function isRecordOf<T>(guards: {
  readonly [F in keyof T]-?: (value: unknown) => value is T[F];
}) {
  const fieldGuards: Readonly<Record<string, (value: unknown) => boolean>> = guards;
  return (raw: unknown): raw is T =>
    isRecord(raw) && Object.entries(fieldGuards).every(([name, guard]) => guard(raw[name]));
}
