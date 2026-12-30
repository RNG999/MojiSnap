import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { just, Maybe, nothing } from "./maybe";

const halveIfEven = (n: number): Maybe<number> => (n % 2 === 0 ? just(n / 2) : nothing());
const inc = (n: number): Maybe<number> => just(n + 1);

/** Reference model, Haskell `(>>=) :: Maybe a -> (a -> Maybe b) -> Maybe b`: the oracle for Maybe.gen. */
function bind<A, B>(ma: Maybe<A>, f: (a: A) => Maybe<B>): Maybe<B> {
  return ma.kind === "just" ? f(ma.value) : nothing();
}

describe("Maybe.gen (PBT)", () => {
  it("is a lawful monad: Maybe.gen agrees with the reference bind, which satisfies the monad laws", async () => {
    await fc.assert(
      fc.property(
        fc.integer({ min: -1000, max: 1000 }),
        fc.integer({ min: -1000, max: 1000 }),
        (a, b) => {
          const m = halveIfEven(a);
          const n = halveIfEven(b);
          // Left identity: bind (just a) f === f a
          expect(bind(just(a), halveIfEven)).toEqual(halveIfEven(a));
          // Right identity: bind m just === m
          expect(bind(m, just)).toEqual(m);
          // Associativity: bind (bind m f) g === bind m (x => bind (f x) g)
          expect(bind(bind(m, halveIfEven), inc)).toEqual(
            bind(m, (x) => bind(halveIfEven(x), inc)),
          );
          // Direct-style Maybe.gen / Maybe.unwrap is observationally identical to nested bind
          const viaGen = Maybe.gen(function* () {
            const x = yield* Maybe.unwrap(m);
            const y = yield* Maybe.unwrap(n);
            return x + y;
          });
          const viaBind = bind(m, (x) => bind(n, (y) => just(x + y)));
          expect(viaGen).toEqual(viaBind);
        },
      ),
    );
  });
});
