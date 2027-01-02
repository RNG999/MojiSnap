import {
  undeferred,
  copyAsData,
  type AsyncHandler,
  type Effect,
  type LawfulSignature,
  type NonPromise,
} from "../model";

/**
 * Runs the program on handlers that read `env`; `env` has to cover only the ops the program uses.
 * The program is handed a copy of each outcome that holds data alone, so that what the types of
 * the outcomes declare is true of the values. A handler that outcomes with anything else is a defect.
 */
export async function interpret<S extends LawfulSignature<S>, A, Env>(
  program: Effect<S, NonPromise<A>>,
  handlers: NoInfer<AsyncHandler<S, Env>>,
  env: Env,
): Promise<NonPromise<A>> {
  let current = undeferred(program);
  while (current.tag === "impure") {
    current = await current.unpack(async (op, cont) => {
      const outcome = copyAsData(await handlers[op.kind](op, env));
      if (outcome.kind === "nothing") {
        throw new Error(`the outcome of ${op.kind} is not data`);
      }
      return undeferred(cont(outcome.value));
    });
  }
  return current.value;
}
