import { describe, expect, it } from "vitest";
import { Effect as Do, bind, handle, perform, pure, type Effect } from "./effect";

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
  handle<Raise & Choose, "Raise", Choose & Finish, number, undefined>(body, () => finish, {
    Raise: () => finish,
  });

/** Follows both answers to every Choose, and counts the Finish performed on the way. */
const finishesOnEveryBranch = (program: Effect<Choose & Finish, undefined>): number => {
  const counted = handle<
    Choose & Finish,
    "Choose" | "Finish",
    Record<never, never>,
    undefined,
    number
  >(program, () => pure(0), {
    Choose: (_op, resume) =>
      bind(resume(true), (left) => bind(resume(false), (right) => pure(left + right))),
    Finish: (_op, resume) => bind(resume(undefined), (rest) => pure(rest + 1)),
  });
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

describe("handle, of the kinds it has no clause for", () => {
  interface Named {
    readonly toString: { readonly in: Record<never, never>; readonly out: number };
  }

  it("performs them as they are, and the rest of the program is still handled", () => {
    const body = bind(perform<Raise & Choose, "Choose">({ kind: "Choose" }), (left) =>
      left ? raise : pure(2),
    );
    const handled = handle<Raise & Choose, "Raise", Choose, number, string>(
      body,
      (value) => pure(`returned ${value}`),
      { Raise: () => pure("raised") },
    );
    const answered = (answer: boolean) =>
      handle<Choose, "Choose", Record<never, never>, string, string>(handled, pure, {
        Choose: (_op, resume) => resume(answer),
      });
    expect(answered(true)).toMatchObject({ tag: "pure", value: "raised" });
    expect(answered(false)).toMatchObject({ tag: "pure", value: "returned 2" });
  });

  it("does not take a kind named like a method of every object for one of its clauses", () => {
    const program = handle<Named & Raise, "Raise", Named, number, number>(
      perform<Named & Raise, "toString">({ kind: "toString" }),
      pure,
      { Raise: () => pure(0) },
    );
    expect(program.tag).toBe("impure");
  });
});
