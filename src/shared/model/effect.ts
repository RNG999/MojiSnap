/**
 * A freer monad: an operation with its continuation, needing no Functor. This is `FFree` of
 * Kiselyov & Ishii (Haskell 2015, section 2.4), not the queue-based `Eff` of their section 3, so
 * left-nested binds cost quadratic time (their section 2.6).
 */
import type { NeedsOf } from "./coeffect";
import { copyAsData } from "./data";

export interface Kinded {
  readonly kind: string;
}

/** JS Promise はネストを自動フラット化して LawfulMonad を破るため、エフェクト応答・返却値から除外する */
export type NonPromise<T> = T extends PromiseLike<unknown> ? never : T;

export type AnswersOf<Op extends Kinded> = {
  readonly [K in Op["kind"]]: unknown;
};

export type LawfulAnswers<Op extends Kinded, Answers extends AnswersOf<Op>> = {
  readonly [K in Op["kind"]]: NonPromise<Answers[K]>;
};

/**
 * `Env` is what the handlers read from their surroundings; `never` accepts handlers of any need.
 * A handler that has its answer at once returns it as it is.
 */
export type AsyncHandler<Op extends Kinded, Answers extends AnswersOf<Op>, Env = unknown> = {
  readonly [K in Op["kind"]]: (
    op: Extract<Op, { readonly kind: K }>,
    env: Env,
  ) => NonPromise<Answers[K]> | Promise<NonPromise<Answers[K]>>;
};

/** Iterable so that `yield*` inside Effect.gen binds its result. */
export type Effect<Op extends Kinded, Answers extends AnswersOf<Op>, A> = (
  | { readonly tag: "pure"; readonly value: A }
  | {
      readonly tag: "impure";
      readonly op: Op;
      readonly cont: (answer: unknown) => Effect<Op, Answers, A>;
    }
) & { readonly [Symbol.iterator]: () => Generator<Effect<Op, Answers, unknown>, A, unknown> };

function* bind<Op extends Kinded, Answers extends AnswersOf<Op>, A>(
  effect: Effect<Op, Answers, A>,
): Generator<Effect<Op, Answers, unknown>, A, unknown> {
  return (yield effect) as A;
}

function impure<Op extends Kinded, Answers extends AnswersOf<Op>, A>(
  op: Op,
  cont: (answer: unknown) => Effect<Op, Answers, A>,
): Effect<Op, Answers, A> {
  const node: Effect<Op, Answers, A> = {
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
  AE extends AnswersOf<E>,
  F extends Kinded,
  AF extends AnswersOf<F>,
> = <O extends E>(op: O) => Effect<F, AF, AE[O["kind"]]>;

export type WireMap<
  E extends Kinded,
  AE extends AnswersOf<E>,
  F extends Kinded,
  AF extends AnswersOf<F>,
> = {
  readonly [K in E["kind"]]: (op: Extract<E, { readonly kind: K }>) => Effect<F, AF, AE[K]>;
};

/** 網羅的な操作別マッピングから型安全な Wire（余対 / copairing）を構築する */
export function createWire<
  E extends Kinded,
  AE extends AnswersOf<E>,
  F extends Kinded,
  AF extends AnswersOf<F>,
>(handlers: WireMap<E, AE, F, AF>): Wire<E, AE, F, AF> {
  return (op) => {
    const fn = handlers[op.kind as E["kind"]] as (o: E) => Effect<F, AF, AE[(typeof op)["kind"]]>;
    return fn(op);
  };
}

export function pure<Op extends Kinded, Answers extends AnswersOf<Op>, A>(
  value: A,
): Effect<Op, Answers, A> {
  const node: Effect<Op, Answers, A> = {
    tag: "pure",
    value,
    [Symbol.iterator]: () => bind(node),
  };
  return node;
}

export function perform<Op extends Kinded, Answers extends AnswersOf<Op>, O extends Op>(
  op: O,
): Effect<Op, Answers, Answers[O["kind"]]> {
  return impure<Op, Answers, Answers[O["kind"]]>(op, (answer) =>
    pure(answer as Answers[O["kind"]]),
  );
}

export function flatMap<Op extends Kinded, Answers extends AnswersOf<Op>, A, B>(
  fa: Effect<Op, Answers, A>,
  f: (a: A) => Effect<Op, Answers, B>,
): Effect<Op, Answers, B> {
  if (fa.tag === "pure") {
    return f(fa.value);
  }
  return impure<Op, Answers, B>(fa.op, (answer) => flatMap(fa.cont(answer), f));
}

export function subst<
  E extends Kinded,
  AE extends AnswersOf<E>,
  F extends Kinded,
  AF extends AnswersOf<F>,
  A,
>(wire: Wire<E, AE, F, AF>, program: Effect<E, AE, A>): Effect<F, AF, A> {
  if (program.tag === "pure") {
    return pure(program.value);
  }
  return flatMap(wire(program.op), (answer) => subst(wire, program.cont(answer)));
}

export function composeWire<
  E extends Kinded,
  AE extends AnswersOf<E>,
  F extends Kinded,
  AF extends AnswersOf<F>,
  G extends Kinded,
  AG extends AnswersOf<G>,
>(w1: Wire<E, AE, F, AF>, w2: Wire<F, AF, G, AG>): Wire<E, AE, G, AG> {
  return (op) => subst(w2, w1(op));
}

/**
 * Kinds that are themselves operations of `Op` are performed as they are and end with `relayed`;
 * only the other kinds need a program. (The relay of Kiselyov & Ishii 2015, section 3.2.)
 */
export function relayWire<Cmd extends Kinded, Op extends Cmd, Answers extends AnswersOf<Op>, Out>(
  programs: {
    readonly [K in Exclude<Cmd, Op>["kind"]]: (
      cmd: Extract<Cmd, { readonly kind: K }>,
    ) => Effect<Op, Answers, Out>;
  },
  relayed: Out,
): (cmd: Cmd) => Effect<Op, Answers, Out> {
  const table: Readonly<Record<string, (cmd: never) => Effect<Op, Answers, Out>>> = programs;
  return (cmd) => {
    const program = Object.hasOwn(table, cmd.kind) ? table[cmd.kind] : undefined;
    return program
      ? (program as (cmd: Cmd) => Effect<Op, Answers, Out>)(cmd)
      : flatMap(perform<Op, Answers, Op>(cmd as Op), () => pure(relayed));
  };
}

/**
 * Do-notation. A generator can only run forward once, but a continuation is a function and may be
 * called again, so each continuation replays `body` from the start with the answers so far.
 * `body` must therefore be pure; the cost is quadratic in the binds of one block.
 */
function gen<Op extends Kinded, Answers extends AnswersOf<Op>, A>(
  body: () => Generator<Effect<Op, Answers, unknown>, A, unknown>,
): Effect<Op, Answers, A> {
  const resume = (answers: readonly unknown[]): Effect<Op, Answers, A> => {
    const steps = body();
    const first = steps.next();
    const step = answers.reduce<IteratorResult<Effect<Op, Answers, unknown>, A>>(
      (_previous, answer) => steps.next(answer),
      first,
    );
    return step.done
      ? pure(step.value)
      : flatMap(step.value, (answer) => resume([...answers, answer]));
  };
  return resume([]);
}

export const Effect = { gen } as const;

/**
 * Runs the program on handlers that read `env`; `env` has to cover only the ops the program uses.
 * The program is handed a copy of each answer that holds data alone, so that what the types of
 * the answers declare is true of the values. A handler that answers with anything else is a defect.
 */
export async function interpretAsync<
  Op extends Kinded,
  Answers extends LawfulAnswers<Op, Answers>,
  A,
  Handlers extends AsyncHandler<Op, Answers, never>,
>(
  program: Effect<Op, Answers, NonPromise<A>>,
  handlers: Handlers,
  ...[env]: unknown extends NeedsOf<Pick<Handlers, Op["kind"]>>
    ? readonly []
    : readonly [env: NeedsOf<Pick<Handlers, Op["kind"]>>]
): Promise<NonPromise<A>> {
  const table: AsyncHandler<Op, Answers, never> = handlers;
  let step: Effect<Op, Answers, NonPromise<A>> = program;
  while (step.tag === "impure") {
    const fn = table[step.op.kind as Op["kind"]] as (op: Op, env: unknown) => unknown;
    const answer = copyAsData(await fn(step.op, env));
    if (answer.kind === "nothing") {
      throw new Error(`the handler of ${step.op.kind} answered with something that is not data`);
    }
    step = step.cont(answer.value);
  }
  return step.value;
}
