import {
  copyAsData,
  type AsyncHandler,
  type Effect,
  type Kinded,
  type LawfulOutcomes,
  type NeedsOf,
  type NonPromise,
} from "../model";

/**
 * Runs the program on handlers that read `env`; `env` has to cover only the ops the program uses.
 * The program is handed a copy of each outcome that holds data alone, so that what the types of
 * the outcomes declare is true of the values. A handler that outcomes with anything else is a defect.
 */
export async function interpret<
  Op extends Kinded,
  Outcomes extends LawfulOutcomes<Op, Outcomes>,
  A,
  Handlers extends AsyncHandler<Op, Outcomes, never>,
>(
  program: Effect<Op, Outcomes, NonPromise<A>>,
  handlers: Handlers,
  ...[env]: unknown extends NeedsOf<Pick<Handlers, Op["kind"]>>
    ? readonly []
    : readonly [env: NeedsOf<Pick<Handlers, Op["kind"]>>]
): Promise<NonPromise<A>> {
  const table: AsyncHandler<Op, Outcomes, never> = handlers;
  let step: Effect<Op, Outcomes, NonPromise<A>> = program;
  while (step.tag === "impure") {
    const fn = table[step.op.kind as Op["kind"]] as (op: Op, env: unknown) => unknown;
    const outcome = copyAsData(await fn(step.op, env));
    if (outcome.kind === "nothing") {
      throw new Error(`the outcome of ${step.op.kind} is not data`);
    }
    step = step.cont(outcome.value);
  }
  return step.value;
}
