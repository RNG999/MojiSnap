import type { Kinded } from "./effect";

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

declare const dispatchBrand: unique symbol;

/** The one capability a view is handed. Only startProgram makes one. */
export type Dispatch<Msg> = ((msg: Msg) => void) & { readonly [dispatchBrand]: true };

export type CmdRunner<Cmd extends Kinded, Msg> = (cmd: Cmd, dispatch: (msg: Msg) => void) => void;
