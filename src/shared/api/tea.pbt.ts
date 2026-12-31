import * as fc from "fast-check";
import { expect, it } from "vitest";
import { noCmd, relayDispatch, type Dispatch } from "../model";
import { startProgram } from "./tea";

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
