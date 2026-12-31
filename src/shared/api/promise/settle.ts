import { err, ok, type Result } from "../../model";

/** Runs the task and turns a rejection into an error message. */
export async function settle<T>(task: () => Promise<T>): Promise<Result<T, string>> {
  try {
    return ok(await task());
  } catch (error: unknown) {
    return err(error instanceof Error ? error.message : String(error));
  }
}
