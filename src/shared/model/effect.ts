/**
 * A freer monad: an operation with its continuation, needing no Functor. This is `FFree` of
 * Kiselyov & Ishii (Haskell 2015, section 2.4), not the queue-based `Eff` of their section 3, so
 * left-nested binds cost quadratic time (their section 2.6).
 */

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

type KindOf<S> = keyof S & string;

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

/** Iterable so that `yield*` inside Effect.gen binds its result. */
interface Bindable<S extends SignatureOf<S>, A> {
  readonly [Symbol.iterator]: () => Generator<Effect<S, unknown>, A, unknown>;
}

type OnOp<S extends SignatureOf<S>, R> = <K extends KindOf<S>>(
  op: OpOf<S, K>,
  rest: (outcome: OutcomeOf<S, K>) => R,
) => R;

/** What is done with an operation call: it must do for a call of any kind, and cannot name it. */
type OnOpCall<S extends SignatureOf<S>, A, R> = <K extends KindOf<S>>(
  op: OpOf<S, K>,
  cont: (outcome: OutcomeOf<S, K>) => Effect<S, A>,
) => R;

/**
 * An operation call `op(v; y. c)` (Pretnar, "An Introduction to Algebraic Effects and Handlers",
 * MFPS 2015, section 1, figure 1): an operation with the continuation that takes its outcome; the
 * `Impure` of Kiselyov & Ishii 2015. Its kind is packed away, as the representation of an
 * abstract type is (Mitchell & Plotkin, "Abstract Types Have Existential Type", TOPLAS 1988,
 * section 3.4): `unpack` hands the two to a function that takes them at any kind, so the outcome
 * of the operation is the one thing that function can hand the continuation.
 */
export interface OpCall<S extends SignatureOf<S>, A> extends Bindable<S, A> {
  readonly tag: "impure";
  readonly unpack: <R>(on: OnOpCall<S, A, R>) => R;
}

export type Effect<S extends SignatureOf<S>, A> =
  | ({ readonly tag: "pure"; readonly value: A } & Bindable<S, A>)
  | OpCall<S, A>;

function* bind<S extends SignatureOf<S>, A>(
  effect: Effect<S, A>,
): Generator<Effect<S, unknown>, A, unknown> {
  return (yield effect) as A;
}

export function pure<S extends SignatureOf<S>, A>(value: A): Effect<S, A> {
  const node: Effect<S, A> = {
    tag: "pure",
    value,
    [Symbol.iterator]: () => bind(node),
  };
  return node;
}

function impure<S extends SignatureOf<S>, K extends KindOf<S>, A>(
  op: OpOf<S, K>,
  cont: (outcome: OutcomeOf<S, K>) => Effect<S, A>,
): Effect<S, A> {
  const node: OpCall<S, A> = {
    tag: "impure",
    unpack: (on) => on<K>(op, cont),
    [Symbol.iterator]: () => bind<S, A>(node),
  };
  return node;
}

export function perform<S extends SignatureOf<S>, K extends KindOf<S>>(
  op: OpOf<S, K>,
): Effect<S, OutcomeOf<S, K>> {
  return impure<S, K, OutcomeOf<S, K>>(op, (outcome) => pure(outcome));
}

/**
 * The one way a program is taken apart. `onPure` and `onOp` make `R` a model of the signature, and
 * this is the homomorphism they induce from the free model (Plotkin & Pretnar, "Handling Algebraic
 * Effects", LMCS 2013, section 4.2); sequencing is one such (section 4.3), and so is rewiring.
 */
function fold<S extends SignatureOf<S>, A, R>(
  program: Effect<S, A>,
  onPure: (value: A) => R,
  onOp: OnOp<S, R>,
): R {
  return program.tag === "pure"
    ? onPure(program.value)
    : program.unpack((op, cont) =>
        onOp(op, (outcome) => fold<S, A, R>(cont(outcome), onPure, onOp)),
      );
}

export function flatMap<S extends SignatureOf<S>, A, B>(
  fa: Effect<S, A>,
  f: (a: A) => Effect<S, B>,
): Effect<S, B> {
  return fold<S, A, Effect<S, B>>(
    fa,
    f,
    <K extends KindOf<S>>(op: OpOf<S, K>, rest: (outcome: OutcomeOf<S, K>) => Effect<S, B>) =>
      impure<S, K, B>(op, rest),
  );
}

/**
 * Each operation of E as a program over F. Taking free monads is itself a monad (Libkind &
 * Spivak, EPTCS 429, 2025, Theorem 2.11: free is left adjoint to forgetful); a Wire is a Kleisli
 * arrow of it, `subst` its extension and `composeWire` its composition. The names are ours.
 */
export type Wire<E extends SignatureOf<E>, F extends SignatureOf<F>> = <K extends KindOf<E>>(
  op: OpOf<E, K>,
) => Effect<F, OutcomeOf<E, K>>;

export type WireMap<E extends SignatureOf<E>, F extends SignatureOf<F>> = {
  readonly [K in KindOf<E>]: (op: OpOf<E, K>) => Effect<F, OutcomeOf<E, K>>;
};

/** 網羅的な操作別マッピングから型安全な Wire（余対 / copairing）を構築する */
export function createWire<E extends SignatureOf<E>, F extends SignatureOf<F>>(
  handlers: WireMap<E, F>,
): Wire<E, F> {
  return (op) => handlers[op.kind](op);
}

export function subst<E extends SignatureOf<E>, F extends SignatureOf<F>, A>(
  wire: Wire<E, F>,
  program: Effect<E, A>,
): Effect<F, A> {
  return fold<E, A, Effect<F, A>>(program, pure, (op, rest) => flatMap(wire(op), rest));
}

export function composeWire<
  E extends SignatureOf<E>,
  F extends SignatureOf<F>,
  G extends SignatureOf<G>,
>(w1: Wire<E, F>, w2: Wire<F, G>): Wire<E, G> {
  return (op) => subst(w2, w1(op));
}

/**
 * The commands of a program are its operations and some of its own: an operation is performed as
 * it is and ends with `relayed`, and each of the others has a program. (The relay of Kiselyov &
 * Ishii 2015, section 3.2.) A command of its own cannot have the kind of an operation.
 */
export function relayWire<Own extends Kinded, S extends SignatureOf<S>, Out>(
  programs: {
    readonly [K in Own["kind"]]: K extends KindOf<S>
      ? never
      : (cmd: Extract<Own, { readonly kind: K }>) => Effect<S, Out>;
  },
  relayed: Out,
): (cmd: Own | OpOf<S>) => Effect<S, Out> {
  const table: Readonly<Record<string, (cmd: never) => Effect<S, Out>>> = programs;
  return (cmd) => {
    const program = Object.hasOwn(table, cmd.kind) ? table[cmd.kind] : undefined;
    return program
      ? (program as (cmd: Own | OpOf<S>) => Effect<S, Out>)(cmd)
      : flatMap(perform<S, KindOf<S>>(cmd as OpOf<S>), () => pure(relayed));
  };
}

/**
 * Do-notation. A generator can only run forward once, but a continuation is a function and may be
 * called again, so each continuation replays `body` from the start with the outcomes so far.
 * `body` must therefore be pure; the cost is quadratic in the binds of one block.
 */
function gen<S extends SignatureOf<S>, A>(
  body: () => Generator<Effect<S, unknown>, A, unknown>,
): Effect<S, A> {
  const resume = (outcomes: readonly unknown[]): Effect<S, A> => {
    const steps = body();
    const first = steps.next();
    const step = outcomes.reduce<IteratorResult<Effect<S, unknown>, A>>(
      (_previous, outcome) => steps.next(outcome),
      first,
    );
    return step.done
      ? pure(step.value)
      : flatMap(step.value, (outcome) => resume([...outcomes, outcome]));
  };
  return resume([]);
}

export const Effect = { gen } as const;
