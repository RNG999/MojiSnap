import { err, ok, type Result } from "../../model";

/** Runs the task and turns a rejection, or a throw, into the error `toError` makes of it. */
export async function settleWith<T, E>(
  task: () => Promise<T>,
  toError: (error: unknown) => E,
): Promise<Result<T, E>> {
  try {
    return ok(await task());
  } catch (error: unknown) {
    return err(toError(error));
  }
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** Runs the task and turns a rejection into an error message. */
export function settle<T>(task: () => Promise<T>): Promise<Result<T, string>> {
  return settleWith(task, errorMessage);
}
