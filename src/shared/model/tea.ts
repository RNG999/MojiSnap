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

export type CmdInterpreter<Cmd extends Kinded, Msg> = {
  readonly [K in Cmd["kind"]]: (
    cmd: Extract<Cmd, { readonly kind: K }>,
    dispatch: (msg: Msg) => void,
  ) => void;
};
