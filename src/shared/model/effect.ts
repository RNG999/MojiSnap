/**
 * A freer monad: an operation with its continuation, needing no Functor (Kiselyov & Ishii,
 * "Freer Monads, More Extensible Effects", Haskell 2015, section 2.4). The continuation is kept as
 * the segments `bind` gave it, as in their section 3.1, so a bind costs the same however binds are
 * nested (left-nested ones were quadratic, their section 2.6).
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
  readonly continuedBy: <B>(rest: Segments<S, A, B>) => Effect<S, B>;
}

/**
 * The continuation of an operation call, kept as the segments it is composed of: one function,
 * or some segments and then more, where what the first give is what the rest take.
 */
interface Segments<S extends SignatureOf<S>, A, B> {
  readonly unpack: <R>(
    onOne: (segment: (a: A) => Effect<S, B>) => R,
    onJoined: <X>(first: Segments<S, A, X>, rest: Segments<S, X, B>) => R,
  ) => R;
}

/**
 * A program not yet run: calling `started` runs it one step on, to a program that may itself be
 * deferred. Running on is a loop (`undeferred`), so programs deferred inside one another take no
 * stack.
 */
interface Deferred<S extends SignatureOf<S>, A> extends Bindable<S, A> {
  readonly tag: "deferred";
  readonly started: () => Effect<S, A>;
  readonly continuedBy: <B>(rest: Segments<S, A, B>) => Effect<S, B>;
}

/** A program whose first step shows: a value, or an operation with the rest behind it. */
type Undeferred<S extends SignatureOf<S>, A> =
  | ({ readonly tag: "pure"; readonly value: A } & Bindable<S, A>)
  | OpCall<S, A>;

export type Effect<S extends SignatureOf<S>, A> = Undeferred<S, A> | Deferred<S, A>;

function* outcomeOf<S extends SignatureOf<S>, A>(
  effect: Effect<S, A>,
): Generator<Effect<S, unknown>, A, unknown> {
  return (yield effect) as A;
}

export function pure<S extends SignatureOf<S>, A>(value: A): Effect<S, A> {
  const node: Undeferred<S, A> = {
    tag: "pure",
    value,
    [Symbol.iterator]: () => outcomeOf(node),
  };
  return node;
}

function oneSegment<S extends SignatureOf<S>, A, B>(
  segment: (a: A) => Effect<S, B>,
): Segments<S, A, B> {
  return { unpack: (onOne) => onOne(segment) };
}

function joined<S extends SignatureOf<S>, A, X, B>(
  first: Segments<S, A, X>,
  rest: Segments<S, X, B>,
): Segments<S, A, B> {
  return { unpack: (_onOne, onJoined) => onJoined(first, rest) };
}

/** Segments and what they are yet to be applied to: the type between the two is packed away. */
interface Unapplied<S extends SignatureOf<S>, B> {
  readonly unpack: <R>(on: <X>(segments: Segments<S, X, B>, x: X) => R) => R;
}

function unappliedTo<S extends SignatureOf<S>, X, B>(
  segments: Segments<S, X, B>,
  x: X,
): Unapplied<S, B> {
  return { unpack: (on) => on(segments, x) };
}

type AppliedOrUnapplied<S extends SignatureOf<S>, B> =
  | { readonly tag: "applied"; readonly effect: Effect<S, B> }
  | { readonly tag: "unapplied"; readonly unapplied: Unapplied<S, B> };

/**
 * One step of applying segments: the first segment is applied, and the rest follow what it gives
 * as they are, none of them composed (`qApp` of Kiselyov & Ishii 2015, section 3.1). Segments
 * that lean left are turned to lean right, which denotes the same composition.
 */
function advancedOnce<S extends SignatureOf<S>, B>(
  unapplied: Unapplied<S, B>,
): AppliedOrUnapplied<S, B> {
  return unapplied.unpack(<X>(segments: Segments<S, X, B>, x: X): AppliedOrUnapplied<S, B> =>
    segments.unpack<AppliedOrUnapplied<S, B>>(
      (segment) => ({ tag: "applied", effect: segment(x) }),
      <Y>(first: Segments<S, X, Y>, rest: Segments<S, Y, B>) =>
        first.unpack<AppliedOrUnapplied<S, B>>(
          (segment) => {
            const inner = segment(x);
            return inner.tag === "pure"
              ? { tag: "unapplied", unapplied: unappliedTo<S, Y, B>(rest, inner.value) }
              : { tag: "applied", effect: inner.continuedBy(rest) };
          },
          <Z>(head: Segments<S, X, Z>, middle: Segments<S, Z, Y>) => ({
            tag: "unapplied",
            unapplied: unappliedTo<S, X, B>(
              joined<S, X, Z, B>(head, joined<S, Z, Y, B>(middle, rest)),
              x,
            ),
          }),
        ),
    ),
  );
}

function applied<S extends SignatureOf<S>, A, B>(segments: Segments<S, A, B>, a: A): Effect<S, B> {
  let progress = advancedOnce<S, B>(unappliedTo<S, A, B>(segments, a));
  while (progress.tag === "unapplied") {
    progress = advancedOnce<S, B>(progress.unapplied);
  }
  return progress.effect;
}

function deferred<S extends SignatureOf<S>, A>(toRun: () => Effect<S, A>): Effect<S, A> {
  const node: Deferred<S, A> = {
    tag: "deferred",
    started: toRun,
    continuedBy: <B>(rest: Segments<S, A, B>) => deferredContinuedBy<S, A, B>(toRun, rest),
    [Symbol.iterator]: () => outcomeOf<S, A>(node),
  };
  return node;
}

function deferredContinuedBy<S extends SignatureOf<S>, X, A>(
  toRun: () => Effect<S, X>,
  segments: Segments<S, X, A>,
): Effect<S, A> {
  const node: Deferred<S, A> = {
    tag: "deferred",
    started: () => {
      const inner = toRun();
      return inner.tag === "pure"
        ? applied<S, X, A>(segments, inner.value)
        : inner.continuedBy(segments);
    },
    continuedBy: <B>(rest: Segments<S, A, B>) =>
      deferredContinuedBy<S, X, B>(toRun, joined<S, X, A, B>(segments, rest)),
    [Symbol.iterator]: () => outcomeOf<S, A>(node),
  };
  return node;
}

export function undeferred<S extends SignatureOf<S>, A>(program: Effect<S, A>): Undeferred<S, A> {
  let reached = program;
  while (reached.tag === "deferred") {
    reached = reached.started();
  }
  return reached;
}

function impure<S extends SignatureOf<S>, K extends KindOf<S>, A>(
  op: OpOf<S, K>,
  segments: Segments<S, OutcomeOf<S, K>, A>,
): Effect<S, A> {
  const node: OpCall<S, A> = {
    tag: "impure",
    unpack: (on) => on<K>(op, (outcome) => applied<S, OutcomeOf<S, K>, A>(segments, outcome)),
    continuedBy: <B>(rest: Segments<S, A, B>) =>
      impure<S, K, B>(op, joined<S, OutcomeOf<S, K>, A, B>(segments, rest)),
    [Symbol.iterator]: () => outcomeOf<S, A>(node),
  };
  return node;
}

export function perform<S extends SignatureOf<S>, K extends KindOf<S>>(
  op: OpOf<S, K>,
): Effect<S, OutcomeOf<S, K>> {
  return impure<S, K, OutcomeOf<S, K>>(
    op,
    oneSegment((outcome) => pure(outcome)),
  );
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
  const reached = undeferred<S, A>(program);
  return reached.tag === "pure"
    ? onPure(reached.value)
    : reached.unpack((op, cont) =>
        onOp(op, (outcome) => fold<S, A, R>(cont(outcome), onPure, onOp)),
      );
}

/**
 * What a handler does with each operation of E: `resume` is the rest of the program, already
 * handled, and a clause may call it once or not at all (effect/resume forbids more).
 */
export type Clauses<E extends SignatureOf<E>, F extends SignatureOf<F>, B> = {
  readonly [K in KindOf<E>]: (
    op: OpOf<E, K>,
    resume: (outcome: OutcomeOf<E, K>) => Effect<F, B>,
  ) => Effect<F, B>;
};

/** Performs the operation in F as it is, and goes on with its outcome. */
function forwarded<F extends SignatureOf<F>, B>(): OnOp<F, Effect<F, B>> {
  return <K extends KindOf<F>>(
    op: OpOf<F, K>,
    resume: (outcome: OutcomeOf<F, K>) => Effect<F, B>,
  ) => impure<F, K, B>(op, oneSegment(resume));
}

/**
 * Handles a program: the clauses make the programs over F that give `B` a model of E, and this
 * is the homomorphism they induce from the free model, which sends what the program returns to
 * `onReturn` (Plotkin & Pretnar, "Handling Algebraic Effects", LMCS 2013, sections 1.2 and 1.3,
 * where every homomorphism from the free model is of this form). The clauses are those of the
 * kinds `H`; an operation of any other kind is one of F too, and is performed there as it is.
 * Sequencing and rewiring are the handlers whose clauses call `resume` once, last.
 */
export function handle<
  E extends SignatureOf<E>,
  H extends KindOf<E>,
  F extends SignatureOf<F> & Omit<E, H>,
  A,
  B,
>(
  program: Effect<E, A>,
  onReturn: (value: A) => Effect<F, B>,
  clauses: Clauses<Pick<E, H>, F, B>,
): Effect<F, B> {
  const own = new Map<string, unknown>(Object.entries(clauses));
  const forward = forwarded<F, B>();
  return fold<E, A, Effect<F, B>>(program, onReturn, (op, resume) => {
    // Unchecked: that the clause found for a kind is the clause of that kind, and that a kind
    // with no clause is a kind of F, as `F extends Omit<E, H>` says.
    const clause = (own.get(op.kind) ?? forward) as OnOp<E, Effect<F, B>>;
    return clause(op, resume);
  });
}

export function bind<S extends SignatureOf<S>, A, B>(
  fa: Effect<S, A>,
  f: (a: A) => Effect<S, B>,
): Effect<S, B> {
  return fa.tag === "pure" ? f(fa.value) : fa.continuedBy(oneSegment(f));
}

/**
 * Each operation of E as a program over F. Taking free monads is itself a monad (Libkind &
 * Spivak, EPTCS 429, 2025, Theorem 2.11: free is left adjoint to forgetful); a Wire is a Kleisli
 * arrow of it, `substFree` its extension (PureScript `substFree :: (f ~> Free g) -> Free f ~> Free g`)
 * and `composeWire` its composition; `Wire` and `composeWire` are our names.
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

export function substFree<E extends SignatureOf<E>, F extends SignatureOf<F>, A>(
  wire: Wire<E, F>,
  program: Effect<E, A>,
): Effect<F, A> {
  return fold<E, A, Effect<F, A>>(program, pure, (op, rest) => bind(wire(op), rest));
}

export function composeWire<
  E extends SignatureOf<E>,
  F extends SignatureOf<F>,
  G extends SignatureOf<G>,
>(w1: Wire<E, F>, w2: Wire<F, G>): Wire<E, G> {
  return (op) => substFree(w2, w1(op));
}

/** The operations of kinds `K` as ones that give `Out`: as commands, say, which end with a message. */
export type PerformedAs<S extends SignatureOf<S>, K extends KindOf<S>, Out> = {
  readonly [P in K]: { readonly in: S[P]["in"]; readonly out: Out };
};

/** Performs the operation it is given as it is, and ends with `end` whatever the operation gave. */
export function performedWith<S extends SignatureOf<S>, Out>(
  end: Out,
): <K extends KindOf<S>>(op: OpOf<S, K>) => Effect<S, Out> {
  return <K extends KindOf<S>>(op: OpOf<S, K>) => bind(perform<S, K>(op), () => pure(end));
}

/** The outcomes a block has been given so far: none, or those before the last and the last. */
type Outcomes = readonly [] | readonly [before: Outcomes, last: unknown];

function oldestFirst(outcomes: Outcomes): readonly unknown[] {
  return outcomes.length === 0 ? [] : [...oldestFirst(outcomes[0]), outcomes[1]];
}

/**
 * Do-notation: the tree a block stands for, flattened with `bind`. `gen` does not run the block;
 * the first look into the program does (`undeferred`, so `fold` and `interpret`), and a block that
 * yields to itself nests no calls. A generator can only run
 * forward once, but a continuation is a function and may be called again. The first call of a
 * continuation runs the generator on; a later one runs `body` again from the start with the
 * outcomes so far. The two reach the same place as long as `body` is pure
 * (scripts/lint/proofs/Notation.lean), and src/shared/model/effect.gen.pbt.ts holds this to the
 * flattened tree.
 */
function gen<S extends SignatureOf<S>, A>(
  body: () => Generator<Effect<S, unknown>, A, unknown>,
): Effect<S, A> {
  const effectAt = (
    running: Generator<Effect<S, unknown>, A, unknown>,
    step: IteratorResult<Effect<S, unknown>, A>,
    outcomes: Outcomes,
  ): Effect<S, A> => {
    if (step.done) {
      return pure(step.value);
    }
    let advanced = false;
    return bind(step.value, (outcome) => {
      const given: Outcomes = [outcomes, outcome];
      if (!advanced) {
        advanced = true;
        return effectAt(running, running.next(outcome), given);
      }
      const rerun = body();
      const stepOfRerun = oldestFirst(given).reduce<IteratorResult<Effect<S, unknown>, A>>(
        (_previous, each) => rerun.next(each),
        rerun.next(),
      );
      return effectAt(rerun, stepOfRerun, given);
    });
  };
  return deferred<S, A>(() => {
    const running = body();
    return effectAt(running, running.next(), []);
  });
}

export const Effect = { gen } as const;
