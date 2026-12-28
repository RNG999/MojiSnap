import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { flatMapMaybe, just, mapMaybe, nothing, type Maybe } from "./maybe";

const halveIfEven = (n: number): Maybe<number> => (n % 2 === 0 ? just(n / 2) : nothing());
const inc = (n: number): Maybe<number> => just(n + 1);

describe("Maybe Monad & Functor laws (PBT)", () => {
  it("satisfies Functor identity and Monad laws", () => {
    fc.assert(
      fc.property(fc.integer({ min: -1000, max: 1000 }), (a) => {
        const m = halveIfEven(a);
        // Functor identity
        expect(mapMaybe(m, (x) => x)).toEqual(m);
        // Left identity
        expect(flatMapMaybe(just(a), halveIfEven)).toEqual(halveIfEven(a));
        // Right identity
        expect(flatMapMaybe(m, just)).toEqual(m);
        // Associativity
        expect(flatMapMaybe(flatMapMaybe(m, halveIfEven), inc)).toEqual(
          flatMapMaybe(m, (x) => flatMapMaybe(halveIfEven(x), inc)),
        );
      }),
    );
  });
});
