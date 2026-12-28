import { describe, expect, it } from "vitest";
import { matchBy, matchKind } from "./match";

describe("matchKind & matchBy", () => {
  it("dispatches exhaustively on kind and custom tag", () => {
    type U =
      | { readonly kind: "A"; readonly v: number }
      | { readonly kind: "B"; readonly s: string };
    const a = { kind: "A", v: 3 } as U;
    expect(matchKind(a, { A: ({ v }) => v + 1, B: ({ s }) => s.length })).toBe(4);

    type T = { readonly tag: "x"; readonly n: number } | { readonly tag: "y"; readonly n: number };
    const y = { tag: "y", n: 5 } as T;
    expect(matchBy("tag", y, { x: ({ n }) => n, y: ({ n }) => n * 2 })).toBe(10);
  });
});
