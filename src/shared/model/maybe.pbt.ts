import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { bind, fmap, just, nothing, type Maybe } from "./maybe";

const halveIfEven = (n: number): Maybe<number> => (n % 2 === 0 ? just(n / 2) : nothing());
const inc = (n: number): Maybe<number> => just(n + 1);

describe("Maybe Monad & Functor laws (PBT)", () => {
  it("satisfies Functor identity and Monad laws", () => {
    fc.assert(
      fc.property(fc.integer({ min: -1000, max: 1000 }), (a) => {
        const m = halveIfEven(a);
        // Functor identity: fmap id === id
        expect(fmap((x: number) => x, m)).toEqual(m);
        // Left identity: bind (just a) f === f a
        expect(bind(just(a), halveIfEven)).toEqual(halveIfEven(a));
        // Right identity: bind m just === m
        expect(bind(m, just)).toEqual(m);
        // Associativity: bind (bind m f) g === bind m (x => bind (f x) g)
        expect(bind(bind(m, halveIfEven), inc)).toEqual(bind(m, (x) => bind(halveIfEven(x), inc)));
      }),
    );
  });
});
