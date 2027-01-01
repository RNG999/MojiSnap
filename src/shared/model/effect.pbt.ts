import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { interpret } from "../api";
import {
  composeWire,
  createWire,
  Effect as Do,
  bind,
  perform,
  pure,
  substFree,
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
  return node.unpack((op, cont) => cont(handler[op.kind](op)));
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
    bind(perform<SigB, "Mul">({ kind: "Mul", n: op.n, k: 2 }), (doubled) => pure(doubled + 1)),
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
  bind(perform<SigA, "Inc">({ kind: "Inc", n: x }), (y) => pure<SigA, number>(y * 2));

const stepSub = (x: number) =>
  bind(perform<SigA, "Inc">({ kind: "Inc", n: x }), (y) => pure<SigA, number>(y - 3));

const stepPlusFive = (x: number) => perform<SigA, "Inc">({ kind: "Inc", n: x + 5 });

describe("Freer Monad & Monad-of-Free-Monads laws (PBT)", () => {
  it("satisfies LawfulMonad (Left Identity, Right Identity, Associativity)", async () => {
    await fc.assert(
      fc.property(fc.integer({ min: -1000, max: 1000 }), (a) => {
        expect(interpretSync(bind(pure<SigA, number>(a), stepDouble), handlerA)).toBe(
          interpretSync(stepDouble(a), handlerA),
        );
        const m = stepDouble(a);
        expect(
          interpretSync(
            bind(m, (x) => pure<SigA, number>(x)),
            handlerA,
          ),
        ).toBe(interpretSync(m, handlerA));
        expect(interpretSync(bind(bind(m, stepDouble), stepSub), handlerA)).toBe(
          interpretSync(
            bind(m, (x) => bind(stepDouble(x), stepSub)),
            handlerA,
          ),
        );
      }),
    );
  });

  it("substFree extends a wire lawfully: identity wire, one operation, bind, composition, and wires compose as a category", async () => {
    await fc.assert(
      fc.property(fc.integer({ min: -500, max: 500 }), (n) => {
        const op: OpA = { kind: "Inc", n };
        const prog = bind(perform<SigA, "Inc">(op), (x) =>
          bind(perform<SigA, "Inc">({ kind: "Inc", n: x }), (y) => pure(y + 10)),
        );

        // identity wire: substFree perform m == m
        expect(interpretSync(substFree(idWireA, prog), handlerA)).toBe(
          interpretSync(prog, handlerA),
        );

        // one operation: substFree h (perform op) == h op
        expect(interpretSync(substFree(wireAB, perform<SigA, "Inc">(op)), handlerB)).toBe(
          interpretSync(wireAB(op), handlerB),
        );

        // bind: substFree h (bind m k) == bind (substFree h m) (x => substFree h (k x))
        expect(interpretSync(substFree(wireAB, bind(prog, stepPlusFive)), handlerB)).toBe(
          interpretSync(
            bind(substFree(wireAB, prog), (x) => substFree(wireAB, stepPlusFive(x))),
            handlerB,
          ),
        );

        // composition: substFree g (substFree h m) == substFree (composeWire h g) m
        expect(interpretSync(substFree(wireBC, substFree(wireAB, prog)), handlerC)).toBe(
          interpretSync(substFree(composeWire(wireAB, wireBC), prog), handlerC),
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
      Inc: (op: OpA) => interpret(composeWire(wireAB, wireBC)(op), asyncHandlerC, undefined),
    };

    await fc.assert(
      fc.asyncProperty(fc.integer({ min: -500, max: 500 }), async (n) => {
        const prog = bind(perform<SigA, "Inc">({ kind: "Inc", n }), (x) =>
          bind(perform<SigA, "Inc">({ kind: "Inc", n: x }), (y) => pure(y * 3)),
        );
        const wired = substFree(composeWire(wireAB, wireBC), prog);

        // Sync fusion: interpret(substFree(w, m), alg) == interpret(m, op => interpret(w(op), alg))
        expect(interpretSync(wired, handlerC)).toBe(interpretSync(prog, composedSyncHandler));

        // Async fusion (valid because AnsA / AnsB / AnsC satisfy NonPromise)
        const lhs = await interpret(wired, asyncHandlerC, undefined);
        const rhs = await interpret(prog, composedAsyncHandler, undefined);
        expect(lhs).toBe(rhs);
      }),
      { numRuns: 50 },
    );
  });

  it("Effect.gen equals the bind chain it stands for, and its continuations can be called again", async () => {
    await fc.assert(
      fc.property(fc.integer(), fc.integer(), fc.integer(), (start, first, second) => {
        const chain = bind(stepDouble(start), (a) => bind(stepSub(a), (b) => pure(a + b)));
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
