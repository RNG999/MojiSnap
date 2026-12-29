/**
 * Freer Monad による代数的エフェクト（Kiselyov & Ishii, Haskell 2015）と
 * 自由モナドのモナド（Libkind & Spivak, ACT 2024: Wire / subst / composeWire）。
 * Functor インスタンスを要求せず、操作 Op と継続 (answer => Effect) を直接保持する。
 * `coeffect.ts`（環境から要求するリソース）と双対をなす。
 */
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

export type AsyncHandler<Op extends Kinded, Answers extends AnswersOf<Op>> = {
  readonly [K in Op["kind"]]: (
    op: Extract<Op, { readonly kind: K }>,
  ) => Promise<NonPromise<Answers[K]>>;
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

/** 自由モナドのモナドにおける Kleisli 射（外部エフェクト F 上に内部エフェクト E を配線する） */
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

/** 自由モナドのモナドにおける Kleisli 拡張：配線 Wire E F をモナド準同型 Freer E ~> Freer F へ持ち上げる */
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

/** 自由モナドのモナドにおける Kleisli 合成：配線 w1: E ~> Freer F と w2: F ~> Freer G を合成する */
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

export async function interpretAsync<
  Op extends Kinded,
  Answers extends LawfulAnswers<Op, Answers>,
  A,
>(
  program: Effect<Op, Answers, NonPromise<A>>,
  handler: AsyncHandler<Op, Answers>,
): Promise<NonPromise<A>> {
  let step: Effect<Op, Answers, NonPromise<A>> = program;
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
