import type { CmdInterpreter, Kinded, Transition } from "../model";

export interface RunningProgram<Model, Msg> {
  readonly getState: () => Model;
  readonly dispatch: (msg: Msg) => void;
  readonly subscribe: (listener: () => void) => () => void;
}

export function startProgram<Model, Msg, Cmd extends Kinded>(config: {
  readonly init: Transition<Model, Cmd>;
  readonly update: (model: Model, msg: Msg) => Transition<Model, Cmd>;
  readonly interpreter: CmdInterpreter<Cmd, Msg>;
}): RunningProgram<Model, Msg> {
  let state = config.init[0];
  const listeners = new Set<() => void>();

  const runCmds = (cmds: readonly Cmd[]): void => {
    for (const cmd of cmds) {
      const handler = config.interpreter[cmd.kind as Cmd["kind"]] as (
        c: Cmd,
        d: (m: Msg) => void,
      ) => void;
      handler(cmd, dispatch);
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
    dispatch,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
