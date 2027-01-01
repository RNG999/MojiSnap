import { describe, expect, it } from "vitest";
import { matchKind, matchKindTo } from "./match";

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

describe("matchKindTo", () => {
  type Request =
    | { readonly kind: "ping" }
    | { readonly kind: "sum"; readonly a: number; readonly b: number };
  interface Results {
    readonly ping: (confirm: (ok: boolean) => void) => string;
    readonly sum: (tell: (total: number) => void) => string;
  }

  it("gives, for the kind, a result of the type that kind has", () => {
    const told: unknown[] = [];
    const handle = (request: Request): string =>
      matchKindTo<Request, Results>(request, {
        ping: () => (confirm) => {
          confirm(true);
          return "pinged";
        },
        sum:
          ({ a, b }) =>
          (tell) => {
            tell(a + b);
            return "summed";
          },
      })((said: boolean | number) => told.push(said));
    expect(handle({ kind: "ping" })).toBe("pinged");
    expect(handle({ kind: "sum", a: 2, b: 3 })).toBe("summed");
    expect(told).toEqual([true, 5]);
  });
});
