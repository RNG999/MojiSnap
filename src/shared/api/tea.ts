import { interpretAsync } from "./interpret";
import {
  copyAsData,
  maybe,
  type AsyncHandler,
  type CmdRunner,
  type Dispatch,
  type Effect,
  type Kinded,
  type LawfulAnswers,
  type Maybe,
  type NeedsOf,
  type Transition,
} from "../model";

export interface RunningProgram<Model, Msg> {
  readonly getState: () => Model;
  readonly dispatch: Dispatch<Msg>;
  readonly subscribe: (listener: () => void) => () => void;
}

/** Runs each command as the program `toProgram` gives for it, and dispatches the message it ends with. */
export function runCmdPrograms<
  Cmd extends Kinded,
  Msg extends Kinded,
  Op extends Kinded,
  Answers extends LawfulAnswers<Op, Answers>,
  Handlers extends AsyncHandler<Op, Answers, never>,
>(
  toProgram: (cmd: Cmd) => Effect<Op, Answers, Maybe<Msg>>,
  handlers: Handlers,
  ...env: unknown extends NeedsOf<Pick<Handlers, Op["kind"]>>
    ? readonly []
    : readonly [env: NeedsOf<Pick<Handlers, Op["kind"]>>]
): CmdRunner<Cmd, Msg> {
  return (cmd, dispatch) => {
    void interpretAsync<Op, Answers, Maybe<Msg>, Handlers>(toProgram(cmd), handlers, ...env).then(
      (outcome) => maybe(undefined, dispatch, outcome),
    );
  };
}

/**
 * `update` is handed a copy of each message that holds data alone, as a program is of each
 * answer: what comes in from a view or from outside is then data by its value, not by its type.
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
