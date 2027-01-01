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

export type OutcomesOf<Op extends Kinded> = {
  readonly [K in Op["kind"]]: unknown;
};

export type LawfulOutcomes<Op extends Kinded, Outcomes extends OutcomesOf<Op>> = {
  readonly [K in Op["kind"]]: NonPromise<Outcomes[K]>;
};

/**
 * `Env` is what the handlers read from their surroundings; `never` accepts handlers of any need.
 * A handler that has its outcome at once returns it as it is.
 */
export type AsyncHandler<Op extends Kinded, Outcomes extends OutcomesOf<Op>, Env = unknown> = {
  readonly [K in Op["kind"]]: (
    op: Extract<Op, { readonly kind: K }>,
    env: Env,
  ) => NonPromise<Outcomes[K]> | Promise<NonPromise<Outcomes[K]>>;
};

/** Iterable so that `yield*` inside Effect.gen binds its result. */
export type Effect<Op extends Kinded, Outcomes extends OutcomesOf<Op>, A> = (
  | { readonly tag: "pure"; readonly value: A }
  | {
      readonly tag: "impure";
      readonly op: Op;
      readonly cont: (outcome: unknown) => Effect<Op, Outcomes, A>;
    }
) & { readonly [Symbol.iterator]: () => Generator<Effect<Op, Outcomes, unknown>, A, unknown> };

function* bind<Op extends Kinded, Outcomes extends OutcomesOf<Op>, A>(
  effect: Effect<Op, Outcomes, A>,
): Generator<Effect<Op, Outcomes, unknown>, A, unknown> {
  return (yield effect) as A;
}

function impure<Op extends Kinded, Outcomes extends OutcomesOf<Op>, A>(
  op: Op,
  cont: (outcome: unknown) => Effect<Op, Outcomes, A>,
): Effect<Op, Outcomes, A> {
  const node: Effect<Op, Outcomes, A> = {
    tag: "impure",
    op,
    cont,
    [Symbol.iterator]: () => bind(node),
  };
  return node;
}

/**
 * Each operation of E as a program over F. Taking free monads is itself a monad (Libkind &
 * Spivak, EPTCS 429, 2025, Theorem 2.11: free is left adjoint to forgetful); a Wire is a Kleisli
 * arrow of it, `subst` its extension and `composeWire` its composition. The names are ours.
 */
export type Wire<
  E extends Kinded,
  AE extends OutcomesOf<E>,
  F extends Kinded,
  AF extends OutcomesOf<F>,
> = <O extends E>(op: O) => Effect<F, AF, AE[O["kind"]]>;

export type WireMap<
  E extends Kinded,
  AE extends OutcomesOf<E>,
  F extends Kinded,
  AF extends OutcomesOf<F>,
> = {
  readonly [K in E["kind"]]: (op: Extract<E, { readonly kind: K }>) => Effect<F, AF, AE[K]>;
};

/** 網羅的な操作別マッピングから型安全な Wire（余対 / copairing）を構築する */
export function createWire<
  E extends Kinded,
  AE extends OutcomesOf<E>,
  F extends Kinded,
  AF extends OutcomesOf<F>,
>(handlers: WireMap<E, AE, F, AF>): Wire<E, AE, F, AF> {
  return (op) => {
    const fn = handlers[op.kind as E["kind"]] as (o: E) => Effect<F, AF, AE[(typeof op)["kind"]]>;
    return fn(op);
  };
}

export function pure<Op extends Kinded, Outcomes extends OutcomesOf<Op>, A>(
  value: A,
): Effect<Op, Outcomes, A> {
  const node: Effect<Op, Outcomes, A> = {
    tag: "pure",
    value,
    [Symbol.iterator]: () => bind(node),
  };
  return node;
}

export function perform<Op extends Kinded, Outcomes extends OutcomesOf<Op>, O extends Op>(
  op: O,
): Effect<Op, Outcomes, Outcomes[O["kind"]]> {
  return impure<Op, Outcomes, Outcomes[O["kind"]]>(op, (outcome) =>
    pure(outcome as Outcomes[O["kind"]]),
  );
}

export function flatMap<Op extends Kinded, Outcomes extends OutcomesOf<Op>, A, B>(
  fa: Effect<Op, Outcomes, A>,
  f: (a: A) => Effect<Op, Outcomes, B>,
): Effect<Op, Outcomes, B> {
  if (fa.tag === "pure") {
    return f(fa.value);
  }
  return impure<Op, Outcomes, B>(fa.op, (outcome) => flatMap(fa.cont(outcome), f));
}

export function subst<
  E extends Kinded,
  AE extends OutcomesOf<E>,
  F extends Kinded,
  AF extends OutcomesOf<F>,
  A,
>(wire: Wire<E, AE, F, AF>, program: Effect<E, AE, A>): Effect<F, AF, A> {
  if (program.tag === "pure") {
    return pure(program.value);
  }
  return flatMap(wire(program.op), (outcome) => subst(wire, program.cont(outcome)));
}

export function composeWire<
  E extends Kinded,
  AE extends OutcomesOf<E>,
  F extends Kinded,
  AF extends OutcomesOf<F>,
  G extends Kinded,
  AG extends OutcomesOf<G>,
>(w1: Wire<E, AE, F, AF>, w2: Wire<F, AF, G, AG>): Wire<E, AE, G, AG> {
  return (op) => subst(w2, w1(op));
}

/**
 * Kinds that are themselves operations of `Op` are performed as they are and end with `relayed`;
 * only the other kinds need a program. (The relay of Kiselyov & Ishii 2015, section 3.2.)
 */
export function relayWire<Cmd extends Kinded, Op extends Cmd, Outcomes extends OutcomesOf<Op>, Out>(
  programs: {
    readonly [K in Exclude<Cmd, Op>["kind"]]: (
      cmd: Extract<Cmd, { readonly kind: K }>,
    ) => Effect<Op, Outcomes, Out>;
  },
  relayed: Out,
): (cmd: Cmd) => Effect<Op, Outcomes, Out> {
  const table: Readonly<Record<string, (cmd: never) => Effect<Op, Outcomes, Out>>> = programs;
  return (cmd) => {
    const program = Object.hasOwn(table, cmd.kind) ? table[cmd.kind] : undefined;
    return program
      ? (program as (cmd: Cmd) => Effect<Op, Outcomes, Out>)(cmd)
      : flatMap(perform<Op, Outcomes, Op>(cmd as Op), () => pure(relayed));
  };
}

/**
 * Do-notation. A generator can only run forward once, but a continuation is a function and may be
 * called again, so each continuation replays `body` from the start with the outcomes so far.
 * `body` must therefore be pure; the cost is quadratic in the binds of one block.
 */
function gen<Op extends Kinded, Outcomes extends OutcomesOf<Op>, A>(
  body: () => Generator<Effect<Op, Outcomes, unknown>, A, unknown>,
): Effect<Op, Outcomes, A> {
  const resume = (outcomes: readonly unknown[]): Effect<Op, Outcomes, A> => {
    const steps = body();
    const first = steps.next();
    const step = outcomes.reduce<IteratorResult<Effect<Op, Outcomes, unknown>, A>>(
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
