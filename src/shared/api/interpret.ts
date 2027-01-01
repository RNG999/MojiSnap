import {
  copyAsData,
  type AsyncHandler,
  type Effect,
  type OpCall,
  type LawfulSignature,
  type NeedsOf,
  type NonPromise,
  type SignatureOf,
} from "../model";

/** The rest of the program after one operation: its outcome, copied as data, goes to its continuation. */
async function runOperation<S extends SignatureOf<S>, K extends keyof S & string, A>(
  node: OpCall<S, K, A>,
  handlers: AsyncHandler<S, never>,
  env: unknown,
): Promise<Effect<S, A>> {
  const outcome = copyAsData(await handlers[node.op.kind](node.op, env as never));
  if (outcome.kind === "nothing") {
    throw new Error(`the outcome of ${node.op.kind} is not data`);
  }
  return node.cont(outcome.value);
}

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
  let current: Effect<S, NonPromise<A>> = program;
  while (current.tag === "impure") {
    current = await runOperation<S, keyof S & string, NonPromise<A>>(current, handlers, env);
  }
  return current.value;
}
