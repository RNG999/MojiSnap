import { describe, expect, it } from "vitest";
import { Effect as Do, bind, forwarded, handle, perform, pure, type Effect } from "./effect";

interface Raise {
  readonly Raise: { readonly in: Record<never, never>; readonly out: never };
}
interface Choose {
  readonly Choose: { readonly in: Record<never, never>; readonly out: boolean };
}
interface Finish {
  readonly Finish: { readonly in: Record<never, never>; readonly out: undefined };
}

const finish = perform<Choose & Finish, "Finish">({ kind: "Finish" });

/** Finishes when the body returns and when it raises. */
const finishing = (body: Effect<Raise & Choose, number>): Effect<Choose & Finish, undefined> =>
  handle<Raise & Choose, Choose & Finish, number, undefined>(body, () => finish, {
    Choose: forwarded(),
    Raise: () => finish,
  });

/** Follows both answers to every Choose, and counts the Finish performed on the way. */
const finishesOnEveryBranch = (program: Effect<Choose & Finish, undefined>): number => {
  const counted = handle<Choose & Finish, Record<never, never>, undefined, number>(
    program,
    () => pure(0),
    {
      Choose: (_op, resume) =>
        bind(resume(true), (left) => bind(resume(false), (right) => pure(left + right))),
      Finish: (_op, resume) => bind(resume(undefined), (rest) => pure(rest + 1)),
    },
  );
  return counted.tag === "pure" ? counted.value : Number.NaN;
};

const raise = perform<Raise & Choose, "Raise">({ kind: "Raise" });

describe("a handler that finishes on return and on Raise", () => {
  it("finishes once, whether the body returns or raises", () => {
    expect(finishesOnEveryBranch(finishing(pure(1)))).toBe(1);
    expect(finishesOnEveryBranch(finishing(bind(raise, () => pure(1))))).toBe(1);
  });

  it("finishes once per branch when an outer clause resumes the body twice", () => {
    const body = Do.gen(function* () {
      const left = yield* perform<Raise & Choose, "Choose">({ kind: "Choose" });
      return left ? yield* raise : 1;
    });
    expect(finishesOnEveryBranch(finishing(body))).toBe(2);
  });
});
