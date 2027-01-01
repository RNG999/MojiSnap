import { describe, expect, it } from "vitest";
import { matchKind, matchKindWithReply } from "./match";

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

describe("matchKindWithReply", () => {
  type Request =
    | { readonly kind: "ping" }
    | { readonly kind: "sum"; readonly a: number; readonly b: number };
  interface Responses {
    readonly ping: { readonly ok: boolean };
    readonly sum: { readonly total: number };
  }

  it("runs the handler of the kind and passes its answer to reply", () => {
    const answers: unknown[] = [];
    const answer = (request: Request): string =>
      matchKindWithReply<Request, Responses, string>(request, (r) => answers.push(r), {
        ping: (_ping, reply) => {
          reply({ ok: true });
          return "pinged";
        },
        sum: ({ a, b }, reply) => {
          reply({ total: a + b });
          return "summed";
        },
      });
    expect(answer({ kind: "ping" })).toBe("pinged");
    expect(answer({ kind: "sum", a: 2, b: 3 })).toBe("summed");
    expect(answers).toEqual([{ ok: true }, { total: 5 }]);
  });
});
