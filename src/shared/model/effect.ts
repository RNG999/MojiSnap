/**
 * Freer Monad による代数的エフェクト（Kiselyov & Ishii, Haskell 2015）。
 * Functor インスタンスを要求せず、操作 Op と継続 (answer => Effect) を直接保持する。
 * `coeffect.ts`（環境から要求するリソース）と双対をなす。
 */
export interface Kinded {
  readonly kind: string;
}

export type AnswersOf<Op extends Kinded> = {
  readonly [K in Op["kind"]]: unknown;
};

export type AsyncHandler<Op extends Kinded, Answers extends AnswersOf<Op>> = {
  readonly [K in Op["kind"]]: (op: Extract<Op, { readonly kind: K }>) => Promise<Answers[K]>;
};

export type SyncHandler<Op extends Kinded, Answers extends AnswersOf<Op>> = {
  readonly [K in Op["kind"]]: (op: Extract<Op, { readonly kind: K }>) => Answers[K];
};

export type Effect<Op extends Kinded, Answers extends AnswersOf<Op>, A> =
  | { readonly tag: "pure"; readonly value: A }
  | {
      readonly tag: "impure";
      readonly op: Op;
      readonly cont: (answer: unknown) => Effect<Op, Answers, A>;
    };

export function pure<Op extends Kinded, Answers extends AnswersOf<Op>, A>(
  value: A,
): Effect<Op, Answers, A> {
  return { tag: "pure", value };
}

export function perform<Op extends Kinded, Answers extends AnswersOf<Op>, O extends Op>(
  op: O,
): Effect<Op, Answers, Answers[O["kind"]]> {
  return {
    tag: "impure",
    op,
    cont: (answer) => pure(answer as Answers[O["kind"]]),
  };
}

export function flatMap<Op extends Kinded, Answers extends AnswersOf<Op>, A, B>(
  fa: Effect<Op, Answers, A>,
  f: (a: A) => Effect<Op, Answers, B>,
): Effect<Op, Answers, B> {
  if (fa.tag === "pure") {
    return f(fa.value);
  }
  return {
    tag: "impure",
    op: fa.op,
    cont: (answer) => flatMap(fa.cont(answer), f),
  };
}

export function map<Op extends Kinded, Answers extends AnswersOf<Op>, A, B>(
  fa: Effect<Op, Answers, A>,
  f: (a: A) => B,
): Effect<Op, Answers, B> {
  return flatMap(fa, (a) => pure(f(a)));
}

export async function interpretAsync<Op extends Kinded, Answers extends AnswersOf<Op>, A>(
  program: Effect<Op, Answers, A>,
  handler: AsyncHandler<Op, Answers>,
): Promise<A> {
  let step: Effect<Op, Answers, A> = program;
  while (step.tag === "impure") {
    const fn = handler[step.op.kind as Op["kind"]] as (op: Op) => Promise<unknown>;
    const answer = await fn(step.op);
    step = step.cont(answer);
  }
  return step.value;
}

export function interpretSync<Op extends Kinded, Answers extends AnswersOf<Op>, A>(
  program: Effect<Op, Answers, A>,
  handler: SyncHandler<Op, Answers>,
): A {
  let step: Effect<Op, Answers, A> = program;
  while (step.tag === "impure") {
    const fn = handler[step.op.kind as Op["kind"]] as (op: Op) => unknown;
    const answer = fn(step.op);
    step = step.cont(answer);
  }
  return step.value;
}
