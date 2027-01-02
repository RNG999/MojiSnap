import * as fc from "fast-check";
import { expect, it, vi } from "vitest";
import {
  bind,
  just,
  noCmd,
  perform,
  pure,
  relayDispatch,
  withCmds,
  type Dispatch,
  type Effect,
  type Maybe,
  type OpOf,
} from "../model";
import { runCmdPrograms, startProgram } from "./tea";

/** What reaches the program when `send` is given a dispatch and uses it. */
function received(send: (dispatch: Dispatch<number>) => void): readonly number[] {
  const program = startProgram<readonly number[], number, never>({
    init: noCmd([]),
    update: (got, msg) => noCmd([...got, msg]),
    run: () => undefined,
  });
  send(program.dispatch);
  return program.getState();
}

it("relays a dispatch as a functor does: the identity changes nothing, and two relays are one", async () => {
  await fc.assert(
    fc.property(
      fc.func(fc.integer()),
      fc.func(fc.integer()),
      fc.array(fc.integer()),
      (outer, inner, owns) => {
        const f = (own: number): number => outer(own);
        const g = (own: number): number => inner(own);
        expect(received((d) => owns.forEach(relayDispatch(d, (own: number) => own)))).toEqual(owns);
        expect(received((d) => owns.forEach(relayDispatch(relayDispatch(d, f), g)))).toEqual(
          received((d) => owns.forEach(relayDispatch(d, (own: number) => f(g(own))))),
        );
      },
    ),
  );
});

interface StepSignature {
  readonly Step: { readonly in: { readonly at: number }; readonly out: undefined };
}
type EndMsg = { readonly kind: "Returned" } | { readonly kind: "Finalised" };

/** `length` steps, then `end`. */
function stepsThen(length: number, at: number, end: EndMsg): Effect<StepSignature, Maybe<EndMsg>> {
  return at === length
    ? pure(just(end))
    : bind(perform<StepSignature, "Step">({ kind: "Step", at }), () =>
        stepsThen(length, at + 1, end),
      );
}

it("ends a run in one of the two: the message the program returned, or the one of the program for a killed command (Ahman & Bauer 2020, Theorem 7)", async () => {
  await fc.assert(
    fc.asyncProperty(
      fc.nat({ max: 6 }),
      fc.nat({ max: 6 }),
      fc.option(fc.nat({ max: 5 }), { nil: undefined }),
      async (length, cleanupLength, killAt) => {
        const killed = killAt !== undefined && killAt < length;
        const performed: number[] = [];
        const handlers = {
          Step: ({ at }: OpOf<StepSignature, "Step">) => {
            performed.push(at);
            return at === killAt ? Promise.reject(new Error("killed")) : undefined;
          },
        };
        const CLEANUP = 100;
        const program = startProgram<readonly EndMsg[], EndMsg, { readonly kind: "Go" }>({
          init: withCmds([], [{ kind: "Go" }]),
          update: (got, msg) => noCmd([...got, msg]),
          run: runCmdPrograms(
            () => stepsThen(length, 0, { kind: "Returned" }),
            () => () => stepsThen(CLEANUP + cleanupLength, CLEANUP, { kind: "Finalised" }),
            handlers,
            undefined,
          ),
        });
        await vi.waitFor(() => expect(program.getState()).toHaveLength(1), { interval: 1 });
        const before = Array.from({ length: killed ? killAt + 1 : length }, (_step, at) => at);
        const cleanup = Array.from({ length: cleanupLength }, (_step, at) => CLEANUP + at);
        expect(performed).toEqual(killed ? [...before, ...cleanup] : before);
        expect(program.getState()).toEqual([{ kind: killed ? "Finalised" : "Returned" }]);
      },
    ),
  );
});
