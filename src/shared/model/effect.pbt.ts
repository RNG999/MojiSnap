import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { interpret } from "../api";
import {
  composeWire,
  createWire,
  Effect as Do,
  flatMap,
  perform,
  pure,
  subst,
  type Effect,
  type OpCall,
  type OpOf,
  type OutcomeOf,
  type SignatureOf,
} from "./effect";

type SyncHandler<S extends SignatureOf<S>> = {
  readonly [K in keyof S & string]: (op: OpOf<S, K>) => OutcomeOf<S, K>;
};

function stepSync<S extends SignatureOf<S>, A>(
  node: OpCall<S, A>,
  handler: SyncHandler<S>,
): Effect<S, A> {
  return node.unpack(
    <K extends keyof S & string>(
      op: OpOf<S, K>,
      cont: (outcome: OutcomeOf<S, K>) => Effect<S, A>,
    ): Effect<S, A> => cont(handler[op.kind](op)),
  );
}

function interpretSync<S extends SignatureOf<S>, A>(
  program: Effect<S, A>,
  handler: SyncHandler<S>,
): A {
  let step: Effect<S, A> = program;
  while (step.tag === "impure") {
    step = stepSync(step, handler);
  }
  return step.value;
}

interface SigA {
  readonly Inc: { readonly in: { readonly n: number }; readonly out: number };
}
type OpA = OpOf<SigA>;

interface SigB {
  readonly Mul: { readonly in: { readonly n: number; readonly k: number }; readonly out: number };
}
type OpB = OpOf<SigB>;

interface SigC {
  readonly Add: { readonly in: { readonly x: number; readonly y: number }; readonly out: number };
}
type OpC = OpOf<SigC>;

const wireAB = createWire<SigA, SigB>({
  Inc: (op) =>
    flatMap(perform<SigB, "Mul">({ kind: "Mul", n: op.n, k: 2 }), (doubled) => pure(doubled + 1)),
});

const wireBC = createWire<SigB, SigC>({
  Mul: (op) => perform<SigC, "Add">({ kind: "Add", x: op.n * op.k, y: 3 }),
});

const handlerA = { Inc: ({ n }: OpA) => n + 1 };
const handlerB = { Mul: ({ n, k }: OpB) => n * k };
const handlerC = { Add: ({ x, y }: OpC) => x + y };
const asyncHandlerC = { Add: ({ x, y }: OpC) => Promise.resolve(x + y) };

const idWireA = createWire<SigA, SigA>({ Inc: (op) => perform<SigA, "Inc">(op) });
const idWireB = createWire<SigB, SigB>({ Mul: (op) => perform<SigB, "Mul">(op) });

const stepDouble = (x: number) =>
  flatMap(perform<SigA, "Inc">({ kind: "Inc", n: x }), (y) => pure<SigA, number>(y * 2));

const stepSub = (x: number) =>
  flatMap(perform<SigA, "Inc">({ kind: "Inc", n: x }), (y) => pure<SigA, number>(y - 3));

const stepPlusFive = (x: number) => perform<SigA, "Inc">({ kind: "Inc", n: x + 5 });

describe("Freer Monad & Monad-of-Free-Monads laws (PBT)", () => {
  it("satisfies LawfulMonad (Left Identity, Right Identity, Associativity)", async () => {
    await fc.assert(
      fc.property(fc.integer({ min: -1000, max: 1000 }), (a) => {
        expect(interpretSync(flatMap(pure<SigA, number>(a), stepDouble), handlerA)).toBe(
          interpretSync(stepDouble(a), handlerA),
        );
        const m = stepDouble(a);
        expect(
          interpretSync(
            flatMap(m, (x) => pure<SigA, number>(x)),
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

  it("subst extends a wire lawfully: identity wire, one operation, bind, composition, and wires compose as a category", async () => {
    await fc.assert(
      fc.property(fc.integer({ min: -500, max: 500 }), (n) => {
        const op: OpA = { kind: "Inc", n };
        const prog = flatMap(perform<SigA, "Inc">(op), (x) =>
          flatMap(perform<SigA, "Inc">({ kind: "Inc", n: x }), (y) => pure(y + 10)),
        );

        // identity wire: subst perform m == m
        expect(interpretSync(subst(idWireA, prog), handlerA)).toBe(interpretSync(prog, handlerA));

        // one operation: subst h (perform op) == h op
        expect(interpretSync(subst(wireAB, perform<SigA, "Inc">(op)), handlerB)).toBe(
          interpretSync(wireAB(op), handlerB),
        );

        // bind: subst h (flatMap m k) == flatMap (subst h m) (x => subst h (k x))
        expect(interpretSync(subst(wireAB, flatMap(prog, stepPlusFive)), handlerB)).toBe(
          interpretSync(
            flatMap(subst(wireAB, prog), (x) => subst(wireAB, stepPlusFive(x))),
            handlerB,
          ),
        );

        // composition: subst g (subst h m) == subst (composeWire h g) m
        expect(interpretSync(subst(wireBC, subst(wireAB, prog)), handlerC)).toBe(
          interpretSync(subst(composeWire(wireAB, wireBC), prog), handlerC),
        );

        // category: the identity wire is a unit of composeWire on both sides
        expect(interpretSync(composeWire(idWireA, wireAB)(op), handlerB)).toBe(
          interpretSync(wireAB(op), handlerB),
        );
        expect(interpretSync(composeWire(wireAB, idWireB)(op), handlerB)).toBe(
          interpretSync(wireAB(op), handlerB),
        );
      }),
    );
  });

  it("fuses: running a wired program equals running the original on the wired handler, sync and async", async () => {
    const composedSyncHandler = {
      Inc: (op: OpA) => interpretSync(composeWire(wireAB, wireBC)(op), handlerC),
    };
    const composedAsyncHandler = {
      Inc: (op: OpA) => interpret(composeWire(wireAB, wireBC)(op), asyncHandlerC),
    };

    await fc.assert(
      fc.asyncProperty(fc.integer({ min: -500, max: 500 }), async (n) => {
        const prog = flatMap(perform<SigA, "Inc">({ kind: "Inc", n }), (x) =>
          flatMap(perform<SigA, "Inc">({ kind: "Inc", n: x }), (y) => pure(y * 3)),
        );
        const wired = subst(composeWire(wireAB, wireBC), prog);

        // Sync fusion: interpret(subst(w, m), alg) == interpret(m, op => interpret(w(op), alg))
        expect(interpretSync(wired, handlerC)).toBe(interpretSync(prog, composedSyncHandler));

        // Async fusion (valid because AnsA / AnsB / AnsC satisfy NonPromise)
        const lhs = await interpret(wired, asyncHandlerC);
        const rhs = await interpret(prog, composedAsyncHandler);
        expect(lhs).toBe(rhs);
      }),
      { numRuns: 50 },
    );
  });

  it("Effect.gen equals the flatMap chain it stands for, and its continuations can be called again", async () => {
    await fc.assert(
      fc.property(fc.integer(), fc.integer(), fc.integer(), (start, first, second) => {
        const chain = flatMap(stepDouble(start), (a) => flatMap(stepSub(a), (b) => pure(a + b)));
        const block = Do.gen(function* () {
          const a = yield* stepDouble(start);
          const b = yield* stepSub(a);
          return a + b;
        });
        expect(interpretSync(block, handlerA)).toBe(interpretSync(chain, handlerA));
        // the same value, run a second time
        expect(interpretSync(block, handlerA)).toBe(interpretSync(chain, handlerA));
        // one continuation, resumed with two different outcomes
        if (block.tag === "impure" && chain.tag === "impure") {
          for (const outcome of [first, second, first]) {
            const given = { Inc: () => outcome };
            expect(interpretSync(stepSync(block, given), handlerA)).toBe(
              interpretSync(stepSync(chain, given), handlerA),
            );
          }
        }
      }),
    );
  });
});
