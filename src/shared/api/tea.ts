import {
  interpretAsync,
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

  const dispatch = (msg: Msg): void => {
    const [nextModel, cmds] = config.update(state, msg);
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
