import type { Kinded } from "./signature";

export type Transition<Model, Cmd extends Kinded> = readonly [Model, readonly Cmd[]];

export function noCmd<Model, Cmd extends Kinded>(model: Model): Transition<Model, Cmd> {
  return [model, []];
}

export function withCmds<Model, Cmd extends Kinded>(
  model: Model,
  cmds: readonly Cmd[],
): Transition<Model, Cmd> {
  return [model, cmds];
}

export type CmdRunner<Cmd extends Kinded, Msg> = (cmd: Cmd, dispatch: (msg: Msg) => void) => void;
