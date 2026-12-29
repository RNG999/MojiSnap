import { describe, expect, it } from "vitest";
import { matchKind } from "./match";

describe("matchKind", () => {
  it("dispatches exhaustively on kind", () => {
    type U =
      | { readonly kind: "A"; readonly v: number }
      | { readonly kind: "B"; readonly s: string };
    const a = { kind: "A", v: 3 } as U;
    const b = { kind: "B", s: "hello" } as U;
    expect(matchKind(a, { A: ({ v }) => v + 1, B: ({ s }) => s.length })).toBe(4);
    expect(matchKind(b, { A: ({ v }) => v + 1, B: ({ s }) => s.length })).toBe(5);
  });
});
