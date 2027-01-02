import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { undeferred, bind, perform, pure, type Effect } from "./effect";
import type { OpOf, OutcomeOf } from "./signature";

interface Sig {
  readonly Ask: { readonly in: { readonly n: number }; readonly out: number };
}

type Arrow = (n: number) => Effect<Sig, number>;

const ask = (n: number) => perform<Sig, "Ask">({ kind: "Ask", n });

/** Arrows composed in some nesting: the leaves, left to right, are the same arrows in order. */
type Nesting =
  | { readonly tag: "arrow"; readonly arrow: Arrow }
  | { readonly tag: "both"; readonly first: Nesting; readonly second: Nesting };

const arrow: fc.Arbitrary<Arrow> = fc.oneof(
  fc.nat(9).map(
    (k): Arrow =>
      (n) =>
        ask(n + k),
  ),
  fc.nat(9).map(
    (k): Arrow =>
      (n) =>
        pure(n * 2 + k),
  ),
  fc.nat(9).map(
    (k): Arrow =>
      (n) =>
        bind(ask(n), (a) => bind(ask(a + k), (b) => pure(a - b))),
  ),
  fc.nat(9).map(
    (k): Arrow =>
      (n) =>
        n % 2 === 0 ? pure(n + k) : ask(k),
  ),
);

const nesting = fc.letrec<{ nesting: Nesting }>((tie) => ({
  nesting: fc.oneof(
    { depthSize: "medium", withCrossShrink: true },
    arrow.map((one): Nesting => ({ tag: "arrow", arrow: one })),
    fc
      .tuple(tie("nesting"), tie("nesting"))
      .map(([first, second]): Nesting => ({ tag: "both", first, second })),
  ),
})).nesting;

const arrowsOf = (nested: Nesting): readonly Arrow[] =>
  nested.tag === "arrow" ? [nested.arrow] : [...arrowsOf(nested.first), ...arrowsOf(nested.second)];

const leftDepthOf = (nested: Nesting): number =>
  nested.tag === "arrow" ? 0 : 1 + leftDepthOf(nested.first);

/** The composition with its binds nested as the nesting is. */
const composedAsNested =
  (nested: Nesting): Arrow =>
  (n) =>
    nested.tag === "arrow"
      ? nested.arrow(n)
      : bind(composedAsNested(nested.first)(n), composedAsNested(nested.second));

/** The composition with every bind nested to the right. */
const composedToTheRight =
  (arrows: readonly Arrow[]): Arrow =>
  (n) => {
    const [first, ...rest] = arrows;
    if (first === undefined) {
      return pure(n);
    }
    return rest.length === 0 ? first(n) : bind(first(n), composedToTheRight(rest));
  };

const answering = (
  outcome: number,
): { readonly [K in keyof Sig]: (op: OpOf<Sig, K>) => OutcomeOf<Sig, K> } => ({
  Ask: () => outcome,
});

/** What a program shows down to a depth: each operation, and what follows each of two outcomes, twice. */
function observedUpTo(toObserve: Effect<Sig, number>, depth: number): unknown {
  const program = undeferred(toObserve);
  if (program.tag === "pure" || depth === 0) {
    return program.tag === "pure" ? program.value : "cut";
  }
  const operation = program.unpack((op) => op);
  const after = (outcome: number) =>
    program.unpack((op, rest) => rest(answering(outcome)[op.kind](op)));
  return [operation, [1, 4, 1].map((outcome) => observedUpTo(after(outcome), depth - 1))];
}

const nestedToTheLeft = (count: number): Effect<Sig, number> =>
  Array.from({ length: count }).reduce<Effect<Sig, number>>(
    (program) => bind(program, (n) => bind(ask(n), (a) => pure(a + 1))),
    ask(0),
  );

function operationsRunBy(program: Effect<Sig, number>): number {
  const state = { at: undeferred(program), operations: 0 };
  while (state.at.tag === "impure") {
    state.at = state.at.unpack((op, rest) => undeferred(rest(answering(op.n)[op.kind](op))));
    state.operations += 1;
  }
  return state.operations;
}

describe("bind", () => {
  it("shows the same program however the binds that compose it are nested", async () => {
    const leftDepths = new Set<number>();
    await fc.assert(
      fc.property(nesting, fc.nat(9), (nested, start) => {
        leftDepths.add(Math.min(leftDepthOf(nested), 3));
        expect(observedUpTo(composedAsNested(nested)(start), 6)).toEqual(
          observedUpTo(composedToTheRight(arrowsOf(nested))(start), 6),
        );
      }),
      { numRuns: 1000 },
    );
    expect([...leftDepths].toSorted()).toEqual([0, 1, 2, 3]);
  });

  it("runs a hundred thousand binds nested to the left, one operation at a time", () => {
    expect(operationsRunBy(nestedToTheLeft(100_000))).toBe(100_001);
  });
});
