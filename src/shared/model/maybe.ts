import { isRecord } from "../lib/guard";

export type Maybe<T> = { readonly kind: "just"; readonly value: T } | { readonly kind: "nothing" };

const NOTHING: Maybe<never> = { kind: "nothing" };

export function just<T>(value: T): Maybe<T> {
  return { kind: "just", value };
}

export function nothing<T = never>(): Maybe<T> {
  return NOTHING;
}

export function toMaybe<T>(value: T | undefined): Maybe<T> {
  return value === undefined ? NOTHING : just(value);
}

export function isMaybeOf<T>(isValue: (value: unknown) => value is T) {
  return (value: unknown): value is Maybe<T> =>
    isRecord(value) &&
    (value["kind"] === "nothing" || (value["kind"] === "just" && isValue(value["value"])));
}

/** Haskell `Data.Maybe.maybe :: b -> (a -> b) -> Maybe a -> b`, with the Maybe first. */
export function maybe<A, B>(ma: Maybe<A>, fallback: B, f: (a: A) => B): B {
  return ma.kind === "just" ? f(ma.value) : fallback;
}

/** Haskell `Data.Maybe.fromMaybe :: a -> Maybe a -> a`, with the Maybe first. */
export function fromMaybe<T>(ma: Maybe<T>, fallback: T): T {
  return ma.kind === "just" ? ma.value : fallback;
}

/** Haskell `elem :: Eq a => a -> Maybe a -> Bool`, with the Maybe first. */
function elem<T>(ma: Maybe<T>, expected: T): boolean {
  return maybe(ma, false, (value) => value === expected);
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

/** Haskell `traverse :: (a -> Maybe b) -> [a] -> Maybe [b]`, with the list first (`for` there): every result, or nothing if one is missing. */
function traverse<A, B>(items: readonly A[], f: (item: A) => Maybe<B>): Maybe<readonly B[]> {
  const found = items.flatMap((item) => maybe<B, readonly B[]>(f(item), [], (value) => [value]));
  return found.length === items.length ? just(found) : NOTHING;
}

export const Maybe = {
  gen,
  unwrap,
  elem,
  traverse,
} as const;
