import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { interpret } from "../api";
import {
  composeWire,
  createWire,
  Effect as Do,
  bind,
  forwarded,
  handle,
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

  interface SigRaise {
    readonly Raise: { readonly in: { readonly code: number }; readonly out: never };
  }
  interface SigChoose {
    readonly Choose: { readonly in: Record<never, never>; readonly out: boolean };
  }
  type SigUser = SigA & SigRaise & SigChoose;

  const inc = (n: number) => perform<SigUser, "Inc">({ kind: "Inc", n });

  /** A program that raises at `raiseAt`, if that is one of its three steps. */
  const raising = (start: number, raiseAt: number): Effect<SigUser, number> =>
    Do.gen(function* () {
      const a =
        raiseAt === 0 ? yield* perform<SigUser, "Raise">({ kind: "Raise", code: 0 }) : start;
      const b = yield* inc(a);
      const c = raiseAt === 1 ? yield* perform<SigUser, "Raise">({ kind: "Raise", code: b }) : b;
      const d = yield* inc(c);
      return raiseAt === 2 ? yield* perform<SigUser, "Raise">({ kind: "Raise", code: d }) : d;
    });

  /** Raise as an exception: its clause does not resume. Choose is answered with `choice`. */
  const caught = <A>(
    program: Effect<SigUser, A>,
    choice: boolean,
  ): Effect<SigA, { readonly raised: number } | { readonly returned: A }> =>
    handle<SigUser, SigA, A, { readonly raised: number } | { readonly returned: A }>(
      program,
      (returned) => pure({ returned }),
      {
        Inc: forwarded(),
        Raise: ({ code }) => pure({ raised: code }),
        Choose: (_op, resume) => resume(choice),
      },
    );

  it("handle is the homomorphism its clauses induce: it sends return to onReturn, an operation to its clause, and commutes with bind", async () => {
    await fc.assert(
      fc.property(
        fc.integer({ min: -500, max: 500 }),
        fc.integer({ min: 0, max: 3 }),
        fc.boolean(),
        (start, raiseAt, choice) => {
          const program = raising(start, raiseAt);
          const then = (x: number): Effect<SigUser, number> =>
            bind(perform<SigUser, "Choose">({ kind: "Choose" }), (left) => inc(left ? x : -x));

          // return: handle (pure a) == onReturn a
          expect(interpretSync(caught(pure<SigUser, number>(start), choice), handlerA)).toEqual({
            returned: start,
          });

          // homomorphism: handle (bind m k) == handle m with onReturn = a => handle (k a)
          const whole = caught(bind(program, then), choice);
          const inSteps = handle<
            SigUser,
            SigA,
            number,
            { readonly raised: number } | { readonly returned: number }
          >(program, (a) => caught(then(a), choice), {
            Inc: forwarded(),
            Raise: ({ code }) => pure({ raised: code }),
            Choose: (_op, resume) => resume(choice),
          });
          expect(interpretSync(whole, handlerA)).toEqual(interpretSync(inSteps, handlerA));

          // a clause that does not resume ends the run with what it gives, whatever follows
          const expected = [
            { raised: 0 },
            { raised: start + 1 },
            { raised: start + 2 },
            { returned: start + 2 },
          ][raiseAt];
          expect(interpretSync(caught(program, choice), handlerA)).toEqual(expected);
        },
      ),
    );
  });

  it("bind and substFree are the handlers that resume once, last", async () => {
    await fc.assert(
      fc.property(fc.integer({ min: -500, max: 500 }), (n) => {
        const prog = bind(perform<SigA, "Inc">({ kind: "Inc", n }), (x) =>
          bind(perform<SigA, "Inc">({ kind: "Inc", n: x }), (y) => pure<SigA, number>(y + 10)),
        );
        expect(
          interpretSync(
            handle<SigA, SigA, number, number>(prog, stepSub, { Inc: forwarded() }),
            handlerA,
          ),
        ).toBe(interpretSync(bind(prog, stepSub), handlerA));
        expect(
          interpretSync(
            handle<SigA, SigB, number, number>(prog, pure, {
              Inc: (op, resume) => bind(wireAB(op), resume),
            }),
            handlerB,
          ),
        ).toBe(interpretSync(substFree(wireAB, prog), handlerB));
      }),
    );
  });

  it("a clause may resume more than once: every answer to Choose is followed, in order", async () => {
    await fc.assert(
      fc.property(fc.integer({ min: -500, max: 500 }), (n) => {
        const program = Do.gen(function* () {
          const first = yield* perform<SigUser, "Choose">({ kind: "Choose" });
          const a = yield* inc(first ? n : -n);
          const second = yield* perform<SigUser, "Choose">({ kind: "Choose" });
          return second ? a : -a;
        });
        const all = handle<SigUser, SigA & SigRaise, number, readonly number[]>(
          program,
          (a) => pure([a]),
          {
            Inc: forwarded(),
            Raise: forwarded(),
            Choose: (_op, resume) =>
              bind(resume(true), (left) =>
                bind(resume(false), (right) => pure([...left, ...right])),
              ),
          },
        );
        const one = (first: boolean, second: boolean): number => {
          const a = (first ? n : -n) + 1;
          return second ? a : -a;
        };
        expect(
          interpretSync(
            handle<SigA & SigRaise, SigA, readonly number[], readonly number[]>(all, pure, {
              Inc: forwarded(),
              Raise: () => pure([]),
            }),
            handlerA,
          ),
        ).toEqual([one(true, true), one(true, false), one(false, true), one(false, false)]);
      }),
    );
  });
});
