import { describe, expect, it } from "vitest";
import conformance from "../../../scripts/lint/proofs/conformance.json";
import { flatMap, interpretAsync, perform, pure, type Effect } from "./effect";

describe("Freer effect interpreter", () => {
  type Op = { readonly kind: "Inc"; readonly n: number };
  type Ans = { readonly Inc: number };
  const handler = { Inc: ({ n }: Op) => Promise.resolve(n + 1) };

  it("interprets chained effects and pure values", async () => {
    const prog = flatMap(perform<Op, Ans, Op>({ kind: "Inc", n: 2 }), (a) =>
      flatMap(perform<Op, Ans, Op>({ kind: "Inc", n: a }), (b) => pure<Op, Ans, number>(b * 10)),
    );
    expect(await interpretAsync(prog, handler)).toBe(40);
    expect(await interpretAsync(pure<Op, Ans, number>(7), handler)).toBe(7);
  });
});

/** The handler of the saved runs (Authority.conformanceHandler). */
const answerOf = (payload: unknown): unknown => {
  if (typeof payload === "number") {
    return [payload, payload + 1];
  }
  return Array.isArray(payload) ? (payload[0] as unknown) : payload;
};

/**
 * scripts/lint/proofs/conformance.json holds runs of the Lean model of the pure layer
 * (Authority.evaluate): a term, the events the outside sees, the value. Each term is written
 * here with the real `flatMap`, `perform` and `pure`, run by the real `interpretAsync`, and
 * must give the same events and value. A run whose value is null ends at a refused answer.
 */
describe("the interpreter runs as the Lean model of the pure layer says", () => {
  type Op = { readonly kind: "Ask"; readonly payload: unknown };
  type Ans = { readonly Ask: unknown };
  type Run = Effect<Op, Ans, unknown>;
  type Term = readonly [string, ...(Term | number)[]];
  type Called = (argument: unknown) => unknown;
  type Closure = (argument: unknown) => Run;
  interface World {
    readonly events: unknown[];
    readonly capabilities: Map<unknown, number>;
  }

  const show = (world: World, value: unknown): unknown => {
    if (Array.isArray(value)) {
      return value.map((part) => show(world, part));
    }
    const name = world.capabilities.get(value);
    const shown = name === undefined ? "function" : { capability: name };
    return typeof value === "function" ? shown : value;
  };

  const capabilityOf = (world: World, name: number): Called => {
    const capability: Called = (argument) => {
      world.events.push(["called", name, show(world, argument)]);
      return argument;
    };
    world.capabilities.set(capability, name);
    return capability;
  };

  /** The right part is built after the left has run, as the model runs them in that order. */
  const both = (left: Run, right: () => Run, f: (a: unknown, b: unknown) => Run): Run =>
    flatMap(left, (a) => flatMap(right(), (b) => f(a, b)));

  const compile = (world: World, term: Term, bound: readonly unknown[]): Run => {
    const [kind, first, second] = term;
    const sub = (part: Term | number | undefined) => compile(world, part as Term, bound);
    const programs: Readonly<Record<string, () => Run>> = {
      number: () => pure(first),
      capability: () => pure(capabilityOf(world, first as number)),
      reference: () => pure(bound[first as number]),
      function: () =>
        pure<Op, Ans, Closure>((argument) => compile(world, first as Term, [argument, ...bound])),
      apply: () =>
        both(
          sub(first),
          () => sub(second),
          (f, a) => (f as Closure)(a),
        ),
      pair: () =>
        both(
          sub(first),
          () => sub(second),
          (a, b) => pure([a, b]),
        ),
      first: () => flatMap(sub(first), (whole) => pure((whole as readonly unknown[])[0])),
      second: () => flatMap(sub(first), (whole) => pure((whole as readonly unknown[])[1])),
      call: () =>
        both(
          sub(first),
          () => sub(second),
          (f, a) => pure((f as Called)(a)),
        ),
      perform: () =>
        flatMap(sub(first), (payload) => perform<Op, Ans, Op>({ kind: "Ask", payload })),
    };
    return (programs[kind] as () => Run)();
  };

  const cases = conformance as readonly {
    readonly term: unknown;
    readonly value: unknown;
    readonly events: unknown;
  }[];

  it("has runs that end in a value and runs that end at a refused answer", () => {
    expect(cases.length).toBeGreaterThan(300);
    expect(cases.some(({ value }) => value === JSON.parse("null"))).toBe(true);
  });

  it.each(cases)("$term", async ({ term, value, events }) => {
    const world: World = { events: [], capabilities: new Map() };
    const handler = {
      Ask: ({ payload }: Op) => {
        world.events.push(["handed", show(world, payload)]);
        return answerOf(payload);
      },
    };
    const running = interpretAsync(compile(world, term as Term, []), handler);
    if (value === JSON.parse("null")) {
      await expect(running).rejects.toThrow("answered with something that is not data");
    } else {
      expect(show(world, await running)).toEqual(value);
    }
    expect(world.events).toEqual(events);
  });
});
