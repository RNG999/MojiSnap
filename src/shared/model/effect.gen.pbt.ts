import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { Effect as Do, undeferred, bind, perform, pure, type Effect } from "./effect";
import type { OpOf, OutcomeOf } from "./signature";

interface Sig {
  readonly Ask: { readonly in: { readonly n: number }; readonly out: number };
}

const ask = (n: number) => perform<Sig, "Ask">({ kind: "Ask", n });

/** The tree a block stands for: each node a program the block yields, each branch an outcome. */
type BlockTree =
  | { readonly tag: "returned"; readonly value: number }
  | {
      readonly tag: "yielded";
      readonly program: Effect<Sig, number>;
      readonly next: readonly [BlockTree, ...BlockTree[]];
    };

const branchOf = (tree: Extract<BlockTree, { tag: "yielded" }>, outcome: number): BlockTree =>
  tree.next[Math.abs(Math.trunc(outcome)) % tree.next.length] ?? tree.next[0];

const writtenWithBind = (tree: BlockTree): Effect<Sig, number> =>
  tree.tag === "returned"
    ? pure(tree.value)
    : bind(tree.program, (outcome) => writtenWithBind(branchOf(tree, outcome)));

function* walk(tree: BlockTree): Generator<Effect<Sig, unknown>, number, unknown> {
  if (tree.tag === "returned") {
    return tree.value;
  }
  return yield* walk(branchOf(tree, yield* tree.program));
}

const blockTree = fc.letrec<{ tree: BlockTree; program: Effect<Sig, number> }>((tie) => ({
  program: fc.oneof(
    { depthSize: "small" },
    fc.nat(9).map(ask),
    fc.nat(9).map((n) => pure<Sig, number>(n)),
    fc.nat(9).map((n) => bind(ask(n), (a) => bind(ask(a), (b) => pure(a + b)))),
    tie("tree").map((tree) => Do.gen(() => walk(tree))),
  ),
  tree: fc.oneof(
    { depthSize: "small", withCrossShrink: true },
    fc.nat(99).map((value): BlockTree => ({ tag: "returned", value })),
    fc
      .tuple(tie("program"), tie("tree"), fc.array(tie("tree"), { maxLength: 2 }))
      .map(([program, first, rest]): BlockTree => ({
        tag: "yielded",
        program,
        next: [first, ...rest],
      })),
  ),
})).tree;

const answering = (
  outcome: number,
): { readonly [K in keyof Sig]: (op: OpOf<Sig, K>) => OutcomeOf<Sig, K> } => ({
  Ask: () => outcome,
});

const depthOf = (tree: BlockTree): number =>
  tree.tag === "returned" ? 0 : 1 + Math.max(...tree.next.map(depthOf));

/**
 * What a program shows down to a depth under the outcomes 0, 1 and 2: each continuation is called
 * in the given order, once more at the end, and once before the others, looked at last.
 */
function seenOf(toSee: Effect<Sig, number>, callOrder: readonly number[], depth: number): unknown {
  const program = undeferred(toSee);
  if (program.tag === "pure" || depth === 0) {
    return program.tag === "pure" ? program.value : "cut";
  }
  const after = (outcome: number) =>
    program.unpack((op, rest) => rest(answering(outcome)[op.kind](op)));
  const outcomes = [0, 1, 2].map((at) => (callOrder[(depth + at) % callOrder.length] ?? 0) % 3);
  const early = after(outcomes[2] ?? 0);
  const seen = [...outcomes, outcomes[0] ?? 0].map((outcome) =>
    seenOf(after(outcome), callOrder, depth - 1),
  );
  return [seen, seenOf(early, callOrder, depth - 1)];
}

const nestedToDepth = (n: number): Effect<Sig, number> =>
  n === 0
    ? pure(0)
    : Do.gen(function* () {
        const below = yield* nestedToDepth(n - 1);
        return below + (yield* ask(1));
      });

function valueWhenEachAskGivesItsN(program: Effect<Sig, number>): number {
  const state = { at: undeferred(program) };
  while (state.at.tag === "impure") {
    state.at = state.at.unpack((op, rest) => undeferred(rest(answering(op.n)[op.kind](op))));
  }
  return state.at.value;
}

describe("Effect.gen", () => {
  it("of the block that walks a tree is the tree writtenWithBind with bind, however its continuations are called", async () => {
    const depths = new Set<number>();
    await fc.assert(
      fc.property(
        blockTree,
        fc.array(fc.nat(2), { minLength: 1, maxLength: 5 }),
        (tree, callOrder) => {
          depths.add(Math.min(depthOf(tree), 3));
          expect(
            seenOf(
              Do.gen(() => walk(tree)),
              callOrder,
              5,
            ),
          ).toEqual(seenOf(writtenWithBind(tree), callOrder, 5));
        },
      ),
      { numRuns: 1000 },
    );
    expect([...depths].toSorted()).toEqual([0, 1, 2, 3]);
  });

  it("runs a block that yields to itself a hundred thousand deep", () => {
    expect(valueWhenEachAskGivesItsN(nestedToDepth(100_000))).toBe(100_000);
  });
});
