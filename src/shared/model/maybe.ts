export type Maybe<T> = { readonly kind: "just"; readonly value: T } | { readonly kind: "nothing" };

export const NOTHING: Maybe<never> = { kind: "nothing" };

export function just<T>(value: T): Maybe<T> {
  return { kind: "just", value };
}

export function nothing<T = never>(): Maybe<T> {
  return NOTHING;
}

export function fromOptional<T>(value: T | undefined): Maybe<T> {
  return value === undefined ? NOTHING : just(value);
}

export function mapMaybe<A, B>(ma: Maybe<A>, f: (a: A) => B): Maybe<B> {
  return ma.kind === "just" ? just(f(ma.value)) : NOTHING;
}

export function flatMapMaybe<A, B>(ma: Maybe<A>, f: (a: A) => Maybe<B>): Maybe<B> {
  return ma.kind === "just" ? f(ma.value) : NOTHING;
}

export function getOrElse<T>(ma: Maybe<T>, fallback: T): T {
  return ma.kind === "just" ? ma.value : fallback;
}
