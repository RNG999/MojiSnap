import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  composeWire,
  flatMap,
  interpretAsync,
  perform,
  pure,
  subst,
  type AnswersOf,
  type Effect,
  type Kinded,
  type Wire,
} from "./effect";

type SyncHandler<Op extends Kinded, Answers extends AnswersOf<Op>> = {
  readonly [K in Op["kind"]]: (op: Extract<Op, { readonly kind: K }>) => Answers[K];
};

/** Reference fold of an Effect with pure handlers: the observation the laws below are stated in. */
function interpretSync<Op extends Kinded, Answers extends AnswersOf<Op>, A>(
  program: Effect<Op, Answers, A>,
  handler: SyncHandler<Op, Answers>,
): A {
  let step: Effect<Op, Answers, A> = program;
  while (step.tag === "impure") {
    const fn = handler[step.op.kind as Op["kind"]] as (op: Op) => unknown;
    step = step.cont(fn(step.op));
  }
  return step.value;
}

type OpA = { readonly kind: "Inc"; readonly n: number };
type AnsA = { readonly Inc: number };

type OpB = { readonly kind: "Mul"; readonly n: number; readonly k: number };
type AnsB = { readonly Mul: number };

type OpC = { readonly kind: "Add"; readonly x: number; readonly y: number };
type AnsC = { readonly Add: number };

const wireAB: Wire<OpA, AnsA, OpB, AnsB> = (op) =>
  flatMap(perform<OpB, AnsB, OpB>({ kind: "Mul", n: op.n, k: 2 }), (doubled) => pure(doubled + 1));

const wireBC: Wire<OpB, AnsB, OpC, AnsC> = (op) =>
  perform<OpC, AnsC, OpC>({ kind: "Add", x: op.n * op.k, y: 3 });

const handlerA = { Inc: ({ n }: OpA) => n + 1 };
const handlerB = { Mul: ({ n, k }: OpB) => n * k };
const handlerC = { Add: ({ x, y }: OpC) => x + y };
const asyncHandlerC = { Add: ({ x, y }: OpC) => Promise.resolve(x + y) };

const idWireA: Wire<OpA, AnsA, OpA, AnsA> = (op) => perform<OpA, AnsA, typeof op>(op);
const idWireB: Wire<OpB, AnsB, OpB, AnsB> = (op) => perform<OpB, AnsB, typeof op>(op);

const stepDouble = (x: number) =>
  flatMap(perform<OpA, AnsA, OpA>({ kind: "Inc", n: x }), (y) => pure<OpA, AnsA, number>(y * 2));

const stepSub = (x: number) =>
  flatMap(perform<OpA, AnsA, OpA>({ kind: "Inc", n: x }), (y) => pure<OpA, AnsA, number>(y - 3));

const stepPlusFive = (x: number) => perform<OpA, AnsA, OpA>({ kind: "Inc", n: x + 5 });

describe("Freer Monad & Monad-of-Free-Monads laws (PBT)", () => {
  it("satisfies LawfulMonad (Left Identity, Right Identity, Associativity)", async () => {
    await fc.assert(
      fc.property(fc.integer({ min: -1000, max: 1000 }), (a) => {
        expect(interpretSync(flatMap(pure<OpA, AnsA, number>(a), stepDouble), handlerA)).toBe(
          interpretSync(stepDouble(a), handlerA),
        );
        const m = stepDouble(a);
        expect(
          interpretSync(
            flatMap(m, (x) => pure<OpA, AnsA, number>(x)),
            handlerA,
          ),
        ).toBe(interpretSync(m, handlerA));
        expect(interpretSync(flatMap(flatMap(m, stepDouble), stepSub), handlerA)).toBe(
          interpretSync(
            flatMap(m, (x) => flatMap(stepDouble(x), stepSub)),
            handlerA,
          ),
        );
      }),
    );
  });

  it("satisfies Monad-of-Free-Monads laws (subst_send, subst_send_op, subst_bind, subst_comp, LawfulCategory Wire)", async () => {
    await fc.assert(
      fc.property(fc.integer({ min: -500, max: 500 }), (n) => {
        const op: OpA = { kind: "Inc", n };
        const prog = flatMap(perform<OpA, AnsA, OpA>(op), (x) =>
          flatMap(perform<OpA, AnsA, OpA>({ kind: "Inc", n: x }), (y) => pure(y + 10)),
        );

        // subst_send: subst perform m == m
        expect(interpretSync(subst(idWireA, prog), handlerA)).toBe(interpretSync(prog, handlerA));

        // subst_send_op: subst h (perform op) == h op
        expect(interpretSync(subst(wireAB, perform<OpA, AnsA, OpA>(op)), handlerB)).toBe(
          interpretSync(wireAB(op), handlerB),
        );

        // subst_bind: subst h (flatMap m k) == flatMap (subst h m) (x => subst h (k x))
        expect(interpretSync(subst(wireAB, flatMap(prog, stepPlusFive)), handlerB)).toBe(
          interpretSync(
            flatMap(subst(wireAB, prog), (x) => subst(wireAB, stepPlusFive(x))),
            handlerB,
          ),
        );

        // subst_comp: subst g (subst h m) == subst (composeWire h g) m
        expect(interpretSync(subst(wireBC, subst(wireAB, prog)), handlerC)).toBe(
          interpretSync(subst(composeWire(wireAB, wireBC), prog), handlerC),
        );

        // LawfulCategory Wire: id_comp & comp_id
        expect(interpretSync(composeWire(idWireA, wireAB)(op), handlerB)).toBe(
          interpretSync(wireAB(op), handlerB),
        );
        expect(interpretSync(composeWire(wireAB, idWireB)(op), handlerB)).toBe(
          interpretSync(wireAB(op), handlerB),
        );
      }),
    );
  });

  it("satisfies Fusion law (foldM_subst) for both sync and async lawful handlers", async () => {
    const composedSyncHandler = {
      Inc: (op: OpA) => interpretSync(composeWire(wireAB, wireBC)(op), handlerC),
    };
    const composedAsyncHandler = {
      Inc: (op: OpA) => interpretAsync(composeWire(wireAB, wireBC)(op), asyncHandlerC),
    };

    await fc.assert(
      fc.asyncProperty(fc.integer({ min: -500, max: 500 }), async (n) => {
        const prog = flatMap(perform<OpA, AnsA, OpA>({ kind: "Inc", n }), (x) =>
          flatMap(perform<OpA, AnsA, OpA>({ kind: "Inc", n: x }), (y) => pure(y * 3)),
        );
        const wired = subst(composeWire(wireAB, wireBC), prog);

        // Sync fusion: interpret(subst(w, m), alg) == interpret(m, op => interpret(w(op), alg))
        expect(interpretSync(wired, handlerC)).toBe(interpretSync(prog, composedSyncHandler));

        // Async fusion (valid because AnsA / AnsB / AnsC satisfy NonPromise)
        const lhs = await interpretAsync(wired, asyncHandlerC);
        const rhs = await interpretAsync(prog, composedAsyncHandler);
        expect(lhs).toBe(rhs);
      }),
      { numRuns: 50 },
    );
  });
});
