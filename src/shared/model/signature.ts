export interface Kinded {
  readonly kind: string;
}

/** JS Promise はネストを自動フラット化して LawfulMonad を破るため、エフェクト応答・返却値から除外する */
export type NonPromise<T> = T extends PromiseLike<unknown> ? never : T;

/**
 * For each kind of operation, what it takes (`in`) and what it gives (`out`): the operation
 * symbols `op : α → β` of a signature (Plotkin & Pretnar, "Handling Algebraic Effects", LMCS
 * 2013, section 2.1). Operations, handlers and programs are all read off this one table, so an
 * operation and its outcome cannot be paired wrongly.
 */
export type SignatureOf<S> = {
  readonly [K in keyof S]: { readonly in: unknown; readonly out: unknown };
};

export type LawfulSignature<S extends SignatureOf<S>> = {
  readonly [K in keyof S]: { readonly in: unknown; readonly out: NonPromise<S[K]["out"]> };
};

export type KindOf<S> = keyof S & string;

export type OpOf<S extends SignatureOf<S>, K extends KindOf<S> = KindOf<S>> = {
  readonly [P in K]: { readonly kind: P } & S[P]["in"];
}[K];

interface ExactKind<in out K> {
  readonly kind: K;
}

/**
 * What the operation of kind `K` gives. While `S` or `K` is still a type parameter this stays a
 * type of its own, which only the outcome of exactly that kind is. (`S[K]["out"]` would not do: as
 * a target, TypeScript relaxes it to its constraint, `unknown`, and then anything is assignable.)
 */
export type OutcomeOf<S extends SignatureOf<S>, K extends KindOf<S>> = readonly [
  S[K],
  ExactKind<K>,
] extends readonly [{ readonly out: infer Out }, unknown]
  ? Out
  : never;

/**
 * `Env` is what the handlers read from their surroundings; `never` accepts handlers of any need.
 * A handler that has its outcome at once returns it as it is.
 */
export type AsyncHandler<S extends SignatureOf<S>, Env = unknown> = {
  readonly [K in KindOf<S>]: (
    op: OpOf<S, K>,
    env: Env,
  ) => OutcomeOf<S, K> | Promise<OutcomeOf<S, K>>;
};
