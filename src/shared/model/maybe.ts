import { isRecord } from "../lib/guard";

export type Maybe<T> = { readonly kind: "just"; readonly value: T } | { readonly kind: "nothing" };

const NOTHING: Maybe<never> = { kind: "nothing" };

export function just<T>(value: T): Maybe<T> {
  return { kind: "just", value };
}

export function nothing<T = never>(): Maybe<T> {
  return NOTHING;
}

export function fromUndefined<T>(value: T | undefined): Maybe<T> {
  return value === undefined ? NOTHING : just(value);
}

export function isMaybeOf<T>(isValue: (value: unknown) => value is T) {
  return (value: unknown): value is Maybe<T> =>
    isRecord(value) &&
    (value["kind"] === "nothing" || (value["kind"] === "just" && isValue(value["value"])));
}

/** Haskell `Data.Maybe.maybe :: b -> (a -> b) -> Maybe a -> b` (catamorphism) */
export function maybe<A, B>(fallback: B, f: (a: A) => B, ma: Maybe<A>): B {
  return ma.kind === "just" ? f(ma.value) : fallback;
}

/** Haskell `Data.Maybe.fromMaybe :: a -> Maybe a -> a` */
export function fromMaybe<T>(fallback: T, ma: Maybe<T>): T {
  return ma.kind === "just" ? ma.value : fallback;
}

/** Setoid / Eq lifting: returns true iff ma is Just and equals expected */
function contains<T>(ma: Maybe<T>, expected: T): boolean {
  return maybe(false, (value) => value === expected, ma);
}

/** Direct-style Partiality helper: unwraps Just(a) or aborts enclosing Maybe.gen with Nothing */
function* unwrap<A>(ma: Maybe<A>): Generator<Maybe<never>, A, unknown> {
  if (ma.kind === "just") {
    return ma.value;
  }
  while (true) {
    yield NOTHING;
  }
}

/** do-notation for Maybe: `yield*` unwraps a just, and the first nothing ends the block. */
function gen<A>(body: () => Generator<Maybe<never>, A, unknown>): Maybe<A> {
  const step = body().next();
  return step.done ? just(step.value) : NOTHING;
}

/** Haskell `traverse :: (a -> Maybe b) -> [a] -> Maybe [b]`: every result, or nothing if one is missing. */
function traverse<A, B>(items: readonly A[], f: (item: A) => Maybe<B>): Maybe<readonly B[]> {
  const found = items.flatMap((item) => maybe<B, readonly B[]>([], (value) => [value], f(item)));
  return found.length === items.length ? just(found) : NOTHING;
}

export const Maybe = {
  gen,
  unwrap,
  contains,
  traverse,
} as const;
