import { describe, expect, it } from "vitest";
import { matchKind } from "./match";

describe("matchKind", () => {
  it("dispatches exhaustively on kind", () => {
    type U =
      | { readonly kind: "A"; readonly v: number }
      | { readonly kind: "B"; readonly s: string };
    const variant = (u: U): U => u;
    const a = variant({ kind: "A", v: 3 });
    const b = variant({ kind: "B", s: "hello" });
    expect(matchKind(a, { A: ({ v }) => v + 1, B: ({ s }) => s.length })).toBe(4);
    expect(matchKind(b, { A: ({ v }) => v + 1, B: ({ s }) => s.length })).toBe(5);
  });
});
