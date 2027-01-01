import { describe, expect, it } from "vitest";
import { flatMap, perform, pure, type OpOf } from "../model";
import { interpret } from "./interpret";

describe("interpret", () => {
  interface Sig {
    readonly Inc: { readonly in: { readonly n: number }; readonly out: number };
  }
  const handler = { Inc: ({ n }: OpOf<Sig>) => Promise.resolve(n + 1) };

  it("interprets chained effects and pure values", async () => {
    const prog = flatMap(perform<Sig, "Inc">({ kind: "Inc", n: 2 }), (a) =>
      flatMap(perform<Sig, "Inc">({ kind: "Inc", n: a }), (b) => pure<Sig, number>(b * 10)),
    );
    expect(await interpret(prog, handler, undefined)).toBe(40);
    expect(await interpret(pure<Sig, number>(7), handler, undefined)).toBe(7);
  });

  it("hands the program a copy of each outcome, and refuses an outcome that is not data", async () => {
    interface Asking {
      readonly Ask: {
        readonly in: Record<never, never>;
        readonly out: { readonly items: readonly number[] };
      };
    }
    const given = { items: [1, 2] };
    const ask = perform<Asking, "Ask">({ kind: "Ask" });

    const told = await interpret(ask, { Ask: () => given }, undefined);
    expect(told).toEqual(given);
    expect(told === given).toBe(false);

    const withFunction = { items: [1], go: () => 1 };
    await expect(interpret(ask, { Ask: () => withFunction }, undefined)).rejects.toThrow(
      "the outcome of Ask is not data",
    );
  });
});
