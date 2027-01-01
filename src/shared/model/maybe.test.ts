import { describe, expect, it } from "vitest";
import { fromMaybe, toMaybe, isMaybeOf, just, Maybe, maybe, nothing } from "./maybe";

const half = (n: number) => (n % 2 === 0 ? just(n / 2) : nothing<number>());

describe("Maybe (Data.Maybe + Effect-style Maybe.gen / Maybe.elem)", () => {
  it("supports just, nothing, maybe, fromMaybe, and Maybe.elem", () => {
    expect(toMaybe(undefined)).toEqual(nothing());
    expect(toMaybe(42)).toEqual(just(42));
    expect(maybe(just(7), "none", (n: number) => `v=${n}`)).toBe("v=7");
    expect(maybe(nothing<number>(), "none", (n: number) => `v=${n}`)).toBe("none");
    expect(fromMaybe(just("ok"), "fallback")).toBe("ok");
    expect(fromMaybe(nothing<string>(), "fallback")).toBe("fallback");
    expect(Maybe.elem(just("a"), "a")).toBe(true);
    expect(Maybe.elem(just("a"), "b")).toBe(false);
    expect(Maybe.elem(nothing<string>(), "a")).toBe(false);
  });

  it("isMaybeOf accepts nothing and a just whose value passes the guard, and nothing else", () => {
    const isMaybeString = isMaybeOf((value): value is string => typeof value === "string");
    expect(isMaybeString(nothing())).toBe(true);
    expect(isMaybeString(just("a"))).toBe(true);
    const sentAndBack: unknown = JSON.parse(JSON.stringify(just("a")));
    expect(isMaybeString(sentAndBack)).toBe(true);
    for (const raw of [just(1), { kind: "just" }, { kind: "other" }, {}, "a", "", undefined, []]) {
      expect(isMaybeString(raw), JSON.stringify(raw)).toBe(false);
    }
  });

  it("supports heterogeneous direct-style Maybe.unwrap inside Maybe.gen and short-circuits on nothing", () => {
    let reachedAfterNothing = false;
    const okResult = Maybe.gen(function* () {
      const n = yield* Maybe.unwrap(just(7));
      const s = yield* Maybe.unwrap(just("px"));
      return `${n}${s}`;
    });
    expect(okResult).toEqual(just("7px"));

    const aborted = Maybe.gen(function* () {
      const n = yield* Maybe.unwrap(just(7));
      const s = yield* Maybe.unwrap(nothing<string>());
      reachedAfterNothing = true;
      return `${n}${s}`;
    });
    expect(aborted).toEqual(nothing());
    expect(reachedAfterNothing).toBe(false);
  });

  it("Maybe.traverse gives every result in order, or nothing if one is missing", () => {
    expect(Maybe.traverse([2, 4, 6], half)).toEqual(just([1, 2, 3]));
    expect(Maybe.traverse([2, 3, 6], half)).toEqual(nothing());
    expect(Maybe.traverse([], half)).toEqual(just([]));
  });
});
