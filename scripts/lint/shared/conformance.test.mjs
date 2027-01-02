import { describe, expect, it } from "vitest";
import { interpret } from "../../../src/shared/api/interpret";
import { bind, forwarded, handle, perform, pure } from "../../../src/shared/model/effect";
import { modelRuns } from "./conformance.mjs";

/**
 * Each term the model ran is written here with the real `bind`, `perform`, `pure` and `handle`,
 * run by the real `interpret`, and must give the events and the value the model gave. A term
 * that ends performs `End`, which no clause resumes; `interpret` is never handed it.
 */
const RUNS = modelRuns();
const REFUSED = JSON.parse("null");

function show(world, value) {
  if (Array.isArray(value)) {
    return value.map((part) => show(world, part));
  }
  const name = world.capabilities.get(value);
  const shown = name === undefined ? "function" : { capability: name };
  return typeof value === "function" ? shown : value;
}

function capabilityOf(world, name) {
  const capability = (argument) => {
    world.events.push(["called", name, show(world, argument)]);
    return argument;
  };
  world.capabilities.set(capability, name);
  return capability;
}

/** The right part is built after the left has run, as the model runs them in that order. */
const both = (left, right, f) => bind(left, (a) => bind(right(), (b) => f(a, b)));

function compile(world, [kind, first, second, third], bound) {
  const sub = (part) => compile(world, part, bound);
  const programs = {
    number: () => pure(first),
    capability: () => pure(capabilityOf(world, first)),
    reference: () => pure(bound[first]),
    function: () => pure((argument) => compile(world, first, [argument, ...bound])),
    apply: () =>
      both(
        sub(first),
        () => sub(second),
        (f, a) => f(a),
      ),
    pair: () =>
      both(
        sub(first),
        () => sub(second),
        (a, b) => pure([a, b]),
      ),
    first: () => bind(sub(first), (whole) => pure(whole[0])),
    second: () => bind(sub(first), (whole) => pure(whole[1])),
    call: () =>
      both(
        sub(first),
        () => sub(second),
        (f, a) => pure(f(a)),
      ),
    perform: () => bind(sub(first), (payload) => perform({ kind: "Ask", payload })),
    end: () => bind(sub(first), (final) => perform({ kind: "End", final })),
    handle: () =>
      handle(sub(first), (returned) => compile(world, second, [returned, ...bound]), {
        Ask: forwarded(),
        End: ({ final }) => compile(world, third, [final, ...bound]),
      }),
  };
  return programs[kind]();
}

/** The handler of the model's runs (Authority.conformanceHandler). */
function outcomeOf(payload) {
  if (typeof payload === "number") {
    return [payload, payload + 1];
  }
  return Array.isArray(payload) ? payload[0] : payload;
}

describe("the interpreter runs as the Lean model of the pure layer says", () => {
  it("has runs that return, runs that end, handled runs, and runs that stop at a refused outcome", () => {
    expect(RUNS.length).toBeGreaterThan(800);
    expect(RUNS.some(({ value }) => value === REFUSED)).toBe(true);
    expect(RUNS.filter(({ ended }) => ended).length).toBeGreaterThan(200);
    expect(RUNS.filter(({ term: [kind] }) => kind === "handle").length).toBeGreaterThan(300);
  });

  it.each(RUNS)("$term", async ({ term, ended, value, events }) => {
    const world = { events: [], capabilities: new Map() };
    const handler = {
      Ask: ({ payload }) => {
        world.events.push(["handed", show(world, payload)]);
        return outcomeOf(payload);
      },
    };
    const whole = handle(compile(world, term, []), (returned) => pure({ ended: false, returned }), {
      Ask: forwarded(),
      End: ({ final }) => pure({ ended: true, returned: final }),
    });
    const running = interpret(whole, handler);
    if (value === REFUSED) {
      await expect(running).rejects.toThrow("is not data");
    } else {
      const outcome = await running;
      expect({ ended: outcome.ended, value: show(world, outcome.returned) }).toEqual({
        ended,
        value,
      });
    }
    expect(world.events).toEqual(events);
  });
});
