import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { fromMaybe, just, Maybe, maybe, nothing } from "./maybe";

const halveIfEven = (n: number): Maybe<number> => (n % 2 === 0 ? just(n / 2) : nothing());
const inc = (n: number): Maybe<number> => just(n + 1);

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

const arbMaybe: fc.Arbitrary<Maybe<number>> = fc
  .option(fc.integer({ min: -3, max: 3 }), {
    nil: undefined,
  })
  .map((value) => (value === undefined ? nothing() : just(value)));
const double = (n: number): number => n * 2;

/** `liftA2 (:)` for Maybe: the head put on the tail when both are there. */
function cons<B>(head: Maybe<B>, tail: Maybe<readonly B[]>): Maybe<readonly B[]> {
  return bind(head, (first) => bind(tail, (rest) => just([first, ...rest])));
}

describe("the Maybe helpers against the equations that define them in Haskell's base", () => {
  it("maybe: `maybe n _ Nothing = n` and `maybe _ f (Just x) = f x`", async () => {
    await fc.assert(
      fc.property(fc.integer(), fc.integer(), (n, x) => {
        expect(maybe(nothing(), n, double)).toBe(n);
        expect(maybe(just(x), n, double)).toBe(double(x));
      }),
    );
  });

  it("fromMaybe: `fromMaybe d x = case x of {Nothing -> d; Just v -> v}`", async () => {
    await fc.assert(
      fc.property(fc.integer(), fc.integer(), (d, v) => {
        expect(fromMaybe(nothing(), d)).toBe(d);
        expect(fromMaybe(just(v), d)).toBe(v);
      }),
    );
  });

  it("Maybe.elem: `elem = any . (==)` over the zero or one values of a Maybe", async () => {
    await fc.assert(
      fc.property(arbMaybe, fc.integer({ min: -3, max: 3 }), (ma, x) => {
        const values = maybe<number, readonly number[]>(ma, [], (value) => [value]);
        expect(Maybe.elem(ma, x)).toBe(values.some((value) => value === x));
      }),
    );
  });

  it("Maybe.traverse: `traverse f = foldr cons_f (pure [])` where `cons_f x ys = liftA2 (:) (f x) ys`", async () => {
    await fc.assert(
      fc.property(fc.array(fc.integer({ min: -20, max: 20 }), { maxLength: 8 }), (items) => {
        const folded = items.reduceRight<Maybe<readonly number[]>>(
          (tail, item) => cons(halveIfEven(item), tail),
          just([]),
        );
        expect(Maybe.traverse(items, halveIfEven)).toEqual(folded);
      }),
    );
  });

  it("Maybe.traverse: `traverse pure = pure`, the purity law", async () => {
    await fc.assert(
      fc.property(fc.array(fc.integer()), (items) => {
        expect(Maybe.traverse(items, just)).toEqual(just(items));
      }),
    );
  });
});
