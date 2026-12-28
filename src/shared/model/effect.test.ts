import { describe, expect, it } from "vitest";
import { flatMap, interpretSync, map, perform, pure } from "./effect";

describe("Freer effect interpreter", () => {
  type Op = { readonly kind: "Inc"; readonly n: number };
  type Ans = { readonly Inc: number };

  it("interprets mapped and chained effects synchronously", () => {
    const prog = flatMap(perform<Op, Ans, Op>({ kind: "Inc", n: 2 }), (a) =>
      map(perform<Op, Ans, Op>({ kind: "Inc", n: a }), (b) => b * 10),
    );
    expect(interpretSync(prog, { Inc: ({ n }) => n + 1 })).toBe(40);
    expect(interpretSync(pure<Op, Ans, number>(7), { Inc: ({ n }) => n + 1 })).toBe(7);
  });
});
