import { interpret } from "./interpret";
import { settle } from "./promise/settle";
import {
  copyAsData,
  maybe,
  type AsyncHandler,
  type CmdRunner,
  type Dispatch,
  type Effect,
  type Kinded,
  type LawfulSignature,
  type Maybe,
  type Result,
  type Transition,
} from "../model";

export interface RunningProgram<Model, Msg> {
  readonly getState: () => Model;
  readonly dispatch: Dispatch<Msg>;
  readonly subscribe: (listener: () => void) => () => void;
}

/**
 * Runs each command as the program `toProgram` gives for it, and dispatches the message it ends
 * with. A handler that rejects stops the program where it is, as a signal does the user code of
 * Ahman & Bauer, "Runners in Action", ESOP 2020, section 3.2; the program `whenKilled` gives for
 * the command is then run in its place, once, as the `kill` clause of their `finally`. Every
 * command has such a program, as their rule for `run` has a clause for every signal (section 4.3),
 * so a run ends in one of the two (their Theorem 7). That program is run on the same handlers,
 * and if it is stopped as well, nothing more is done.
 */
export function runCmdPrograms<
  Cmd extends Kinded,
  Msg extends Kinded,
  S extends LawfulSignature<S>,
  Env,
>(
  toProgram: (cmd: Cmd) => Effect<S, Maybe<Msg>>,
  whenKilled: (signal: string) => (cmd: Cmd) => Effect<S, Maybe<Msg>>,
  handlers: NoInfer<AsyncHandler<S, Env>>,
  env: Env,
): CmdRunner<Cmd, Msg> {
  const run = (program: Effect<S, Maybe<Msg>>): Promise<Result<Maybe<Msg>, string>> =>
    settle(() => interpret<S, Maybe<Msg>, Env>(program, handlers, env));
  return (cmd, dispatch) => {
    void run(toProgram(cmd))
      .then((end) => (end.ok ? end : run(whenKilled(end.error)(cmd))))
      .then((end) => (end.ok ? maybe(end.value, undefined, dispatch) : undefined));
  };
}

/**
 * `update` is handed a copy of each message that holds data alone, as a program is of each
 * outcome: what comes in from a view or from outside is then data by its value, not by its type.
 */
export function startProgram<Model, Msg, Cmd extends Kinded>(config: {
  readonly init: Transition<Model, Cmd>;
  readonly update: (model: Model, msg: Msg) => Transition<Model, Cmd>;
  readonly run: CmdRunner<Cmd, Msg>;
}): RunningProgram<Model, Msg> {
  let state = config.init[0];
  const listeners = new Set<() => void>();

  const runCmds = (cmds: readonly Cmd[]): void => {
    for (const cmd of cmds) {
      config.run(cmd, dispatch);
    }
  };

  const dispatch = (sent: Msg): void => {
    const msg = copyAsData(sent);
    if (msg.kind === "nothing") {
      throw new Error("a message that holds something other than data was dispatched");
    }
    const [nextModel, cmds] = config.update(state, msg.value);
    if (nextModel !== state) {
      state = nextModel;
      for (const listener of listeners) {
        listener();
      }
    }
    if (cmds.length > 0) {
      runCmds(cmds);
    }
  };

  if (config.init[1].length > 0) {
    runCmds(config.init[1]);
  }

  return {
    getState: () => state,
    dispatch: dispatch as Dispatch<Msg>,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
