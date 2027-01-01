import {
  copyAsData,
  type AsyncHandler,
  type Effect,
  type Kinded,
  type LawfulAnswers,
  type NeedsOf,
  type NonPromise,
} from "../model";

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
