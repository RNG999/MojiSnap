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

export function fromNonEmpty(value: string): Maybe<string> {
  return value.length > 0 ? just(value) : NOTHING;
}

/** Haskell `Data.Maybe.maybe :: b -> (a -> b) -> Maybe a -> b` (catamorphism) */
export function maybe<A, B>(fallback: B, f: (a: A) => B, ma: Maybe<A>): B {
  return ma.kind === "just" ? f(ma.value) : fallback;
}

/** Haskell `Data.Maybe.fromMaybe :: a -> Maybe a -> a` */
export function fromMaybe<T>(fallback: T, ma: Maybe<T>): T {
  return ma.kind === "just" ? ma.value : fallback;
}

/** Haskell `Functor.fmap :: (a -> b) -> Maybe a -> Maybe b` */
export function fmap<A, B>(f: (a: A) => B, ma: Maybe<A>): Maybe<B> {
  return ma.kind === "just" ? just(f(ma.value)) : NOTHING;
}

/** Haskell `Monad.(>>=) :: Maybe a -> (a -> Maybe b) -> Maybe b` */
export function bind<A, B>(ma: Maybe<A>, f: (a: A) => Maybe<B>): Maybe<B> {
  return ma.kind === "just" ? f(ma.value) : NOTHING;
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

/** Direct-style do-notation for Maybe via JS one-shot delimited continuation (Generator) */
function gen<A>(body: () => Generator<Maybe<never>, A, unknown>): Maybe<A> {
  const step = body().next();
  return step.done ? just(step.value) : NOTHING;
}

export const Maybe = {
  gen,
  unwrap,
  contains,
} as const;
