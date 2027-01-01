import {
  copyAsData,
  type AsyncHandler,
  type Effect,
  type LawfulSignature,
  type NeedsOf,
  type NonPromise,
} from "../model";

/**
 * Runs the program on handlers that read `env`; `env` has to cover only the ops the program uses.
 * The program is handed a copy of each outcome that holds data alone, so that what the types of
 * the outcomes declare is true of the values. A handler that outcomes with anything else is a defect.
 */
export async function interpret<
  S extends LawfulSignature<S>,
  A,
  Handlers extends AsyncHandler<S, never>,
>(
  program: Effect<S, NonPromise<A>>,
  handlers: Handlers,
  ...[env]: unknown extends NeedsOf<Pick<Handlers, keyof S & string>>
    ? readonly []
    : readonly [env: NeedsOf<Pick<Handlers, keyof S & string>>]
): Promise<NonPromise<A>> {
  const handlerOf: AsyncHandler<S, never> = handlers;
  let current: Effect<S, NonPromise<A>> = program;
  while (current.tag === "impure") {
    current = await current.unpack(async (op, cont) => {
      const outcome = copyAsData(await handlerOf[op.kind](op, env as never));
      if (outcome.kind === "nothing") {
        throw new Error(`the outcome of ${op.kind} is not data`);
      }
      return cont(outcome.value);
    });
  }
  return current.value;
}
