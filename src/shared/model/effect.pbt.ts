import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { flatMap, interpretSync, perform, pure } from "./effect";

describe("Freer Monad laws (PBT)", () => {
  it("satisfies Left Identity, Right Identity, and Associativity", () => {
    type Op = { readonly kind: "Add"; readonly delta: number };
    type Ans = { readonly Add: number };
    const handler = { Add: ({ delta }: Op) => delta + 1 };

    const f = (x: number) =>
      flatMap(perform<Op, Ans, Op>({ kind: "Add", delta: x }), (y) => pure<Op, Ans, number>(y * 2));
    const g = (x: number) =>
      flatMap(perform<Op, Ans, Op>({ kind: "Add", delta: x }), (y) => pure<Op, Ans, number>(y - 3));

    fc.assert(
      fc.property(fc.integer({ min: -1000, max: 1000 }), (a) => {
        expect(interpretSync(flatMap(pure<Op, Ans, number>(a), f), handler)).toBe(
          interpretSync(f(a), handler),
        );
        const m = f(a);
        expect(
          interpretSync(
            flatMap(m, (x) => pure<Op, Ans, number>(x)),
            handler,
          ),
        ).toBe(interpretSync(m, handler));
        const left = flatMap(flatMap(m, f), g);
        const right = flatMap(m, (x) => flatMap(f(x), g));
        expect(interpretSync(left, handler)).toBe(interpretSync(right, handler));
      }),
    );
  });
});
