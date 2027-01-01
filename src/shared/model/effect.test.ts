import { describe, expect, it } from "vitest";
import { flatMap, interpretAsync, perform, pure } from "./effect";

describe("Freer effect interpreter", () => {
  type Op = { readonly kind: "Inc"; readonly n: number };
  type Ans = { readonly Inc: number };
  const handler = { Inc: ({ n }: Op) => Promise.resolve(n + 1) };

  it("interprets chained effects and pure values", async () => {
    const prog = flatMap(perform<Op, Ans, Op>({ kind: "Inc", n: 2 }), (a) =>
      flatMap(perform<Op, Ans, Op>({ kind: "Inc", n: a }), (b) => pure<Op, Ans, number>(b * 10)),
    );
    expect(await interpretAsync(prog, handler)).toBe(40);
    expect(await interpretAsync(pure<Op, Ans, number>(7), handler)).toBe(7);
  });
});
