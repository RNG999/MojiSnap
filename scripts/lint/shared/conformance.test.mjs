import { describe, expect, it } from "vitest";
import { interpretAsync } from "../../../src/shared/api/interpret";
import { flatMap, perform, pure } from "../../../src/shared/model/effect";
import { modelRuns } from "./conformance.mjs";

/**
 * Each term the model ran is written here with the real `flatMap`, `perform` and `pure`, run by
 * the real `interpretAsync`, and must give the events and the value the model gave.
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
const both = (left, right, f) => flatMap(left, (a) => flatMap(right(), (b) => f(a, b)));

function compile(world, [kind, first, second], bound) {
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
    first: () => flatMap(sub(first), (whole) => pure(whole[0])),
    second: () => flatMap(sub(first), (whole) => pure(whole[1])),
    call: () =>
      both(
        sub(first),
        () => sub(second),
        (f, a) => pure(f(a)),
      ),
    perform: () => flatMap(sub(first), (payload) => perform({ kind: "Ask", payload })),
  };
  return programs[kind]();
}

/** The handler of the model's runs (Authority.conformanceHandler). */
function answerOf(payload) {
  if (typeof payload === "number") {
    return [payload, payload + 1];
  }
  return Array.isArray(payload) ? payload[0] : payload;
}

describe("the interpreter runs as the Lean model of the pure layer says", () => {
  it("has runs that end in a value and runs that end at a refused answer", () => {
    expect(RUNS.length).toBeGreaterThan(300);
    expect(RUNS.some(({ value }) => value === REFUSED)).toBe(true);
  });

  it.each(RUNS)("$term", async ({ term, value, events }) => {
    const world = { events: [], capabilities: new Map() };
    const handler = {
      Ask: ({ payload }) => {
        world.events.push(["handed", show(world, payload)]);
        return answerOf(payload);
      },
    };
    const running = interpretAsync(compile(world, term, []), handler);
    if (value === REFUSED) {
      await expect(running).rejects.toThrow("answered with something that is not data");
    } else {
      expect(show(world, await running)).toEqual(value);
    }
    expect(world.events).toEqual(events);
  });
});
