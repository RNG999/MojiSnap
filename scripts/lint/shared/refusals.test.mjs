import path from "node:path";
import { describe, expect, it } from "vitest";
import { ROOT_DIR } from "./files.mjs";
import { typeErrorsOf } from "./refusals.mjs";

const EFFECT = path.join(ROOT_DIR, "src/shared/model/effect");

/** A program that asks, may raise, and returns a number; `Raise` gives nothing. */
const SETUP = `
import { handle, perform, pure, type Effect } from ${JSON.stringify(EFFECT)};
interface Ask { readonly Ask: { readonly in: { readonly n: number }; readonly out: number } }
interface Raise { readonly Raise: { readonly in: { readonly code: number }; readonly out: never } }
interface Tell { readonly Tell: { readonly in: Record<never, never>; readonly out: string } }
declare const program: Effect<Ask & Raise & Tell, number>;
export const raised = perform<Raise, "Raise">({ kind: "Raise", code: 0 });
`;

const CASES = [
  {
    what: "a handler of Raise that leaves Ask and Tell to be performed",
    code: `export const handled: Effect<Ask & Tell, number> =
      handle<Ask & Raise & Tell, "Raise", Ask & Tell, number, number>(program, pure, {
        Raise: ({ code }) => pure(code),
      });`,
    errors: [],
  },
  {
    what: "a handler of Ask that resumes with its outcome",
    code: `export const handled = handle<Ask & Raise & Tell, "Ask", Raise & Tell, number, number>(
      program, pure, { Ask: ({ n }, resume) => resume(n) });`,
    errors: [],
  },
  {
    what: "a result that claims Tell is handled, with no clause for it",
    code: `export const handled = handle<Ask & Raise & Tell, "Raise", Ask, number, number>(
      program, pure, { Raise: ({ code }) => pure(code) });`,
    errors: ["TS2344"],
  },
  {
    what: "a result that claims every kind is handled, with one clause",
    code: `export const handled = handle<Ask & Raise & Tell, "Raise", Record<never, never>, number, number>(
      program, pure, { Raise: ({ code }) => pure(code) });`,
    errors: ["TS2344"],
  },
  {
    what: "a kind that is left to be performed at another outcome type",
    code: `interface Told { readonly Tell: { readonly in: Record<never, never>; readonly out: number } }
    export const handled = handle<Ask & Raise & Tell, "Raise", Ask & Told, number, number>(
      program, pure, { Raise: ({ code }) => pure(code) });`,
    errors: ["TS2344"],
  },
  {
    what: "a named kind with no clause",
    code: `export const handled = handle<Ask & Raise & Tell, "Raise" | "Ask", Tell, number, number>(
      program, pure, { Raise: ({ code }) => pure(code) });`,
    errors: ["TS2741"],
  },
  {
    what: "a clause for a kind that is not named",
    code: `export const handled = handle<Ask & Raise & Tell, "Raise", Ask & Tell, number, number>(
      program, pure, { Raise: ({ code }) => pure(code), Ask: () => pure(0) });`,
    errors: ["TS2353"],
  },
  {
    what: "a clause that resumes with the outcome of another kind",
    code: `export const handled = handle<Ask & Raise & Tell, "Ask", Raise & Tell, number, number>(
      program, pure, { Ask: (_op, resume) => resume("text") });`,
    errors: ["TS2345"],
  },
  {
    what: "a clause that resumes an operation that gives nothing",
    code: `export const handled = handle<Ask & Raise & Tell, "Raise", Ask & Tell, number, number>(
      program, pure, { Raise: ({ code }, resume) => resume(code) });`,
    errors: ["TS2345"],
  },
  {
    what: "a clause that performs an operation the result does not have",
    code: `export const handled = handle<Ask & Raise & Tell, "Raise", Ask & Tell, number, number>(
      program, pure, { Raise: () => raised });`,
    errors: ["TS2322"],
  },
];

describe("what the type checker refuses of handle", () => {
  it("accepts the handlers that are sound and refuses each unsound one, by the error listed", () => {
    const reported = typeErrorsOf(CASES.map(({ code }) => `${SETUP}${code}\n`));
    expect(CASES.map(({ what }, index) => ({ what, errors: reported[index] }))).toEqual(
      CASES.map(({ what, errors }) => ({ what, errors })),
    );
    expect(CASES.filter(({ errors }) => errors.length === 0).length).toBeGreaterThan(0);
  });
});
