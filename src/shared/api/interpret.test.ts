import { describe, expect, it } from "vitest";
import { flatMap, perform, pure } from "../model";
import { interpretAsync } from "./interpret";

describe("interpretAsync", () => {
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

  it("hands the program a copy of each answer, and refuses an answer that is not data", async () => {
    type Ask = { readonly kind: "Ask" };
    type Told = { readonly Ask: { readonly items: readonly number[] } };
    const given = { items: [1, 2] };
    const ask = perform<Ask, Told, Ask>({ kind: "Ask" });

    const told = await interpretAsync(ask, { Ask: () => given });
    expect(told).toEqual(given);
    expect(told === given).toBe(false);

    const withFunction = { items: [1], go: () => 1 };
    await expect(interpretAsync(ask, { Ask: () => withFunction })).rejects.toThrow(
      "the handler of Ask answered with something that is not data",
    );
  });
});
