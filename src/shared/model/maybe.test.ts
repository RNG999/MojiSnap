import { describe, expect, it } from "vitest";
import { bind, fmap, fromMaybe, fromUndefined, just, Maybe, maybe, nothing } from "./maybe";

describe("Maybe (Data.Maybe + Effect-style Maybe.gen / Maybe.contains)", () => {
  it("supports just, nothing, maybe, fromMaybe, fmap, bind, and Maybe.contains", () => {
    expect(fromUndefined(undefined)).toEqual(nothing());
    expect(fromUndefined(42)).toEqual(just(42));
    expect(fmap((n: number) => n * 2, just(3))).toEqual(just(6));
    expect(fmap((n: number) => n * 2, nothing<number>())).toEqual(nothing());
    expect(bind(just(3), (n) => (n > 0 ? just(n + 1) : nothing()))).toEqual(just(4));
    expect(maybe("none", (n: number) => `v=${n}`, just(7))).toBe("v=7");
    expect(maybe("none", (n: number) => `v=${n}`, nothing<number>())).toBe("none");
    expect(fromMaybe("fallback", just("ok"))).toBe("ok");
    expect(fromMaybe("fallback", nothing<string>())).toBe("fallback");
    expect(Maybe.contains(just("a"), "a")).toBe(true);
    expect(Maybe.contains(just("a"), "b")).toBe(false);
    expect(Maybe.contains(nothing<string>(), "a")).toBe(false);
  });

  it("supports heterogeneous direct-style Maybe.unwrap inside Maybe.gen and short-circuits on nothing", () => {
    let reachedAfterNothing = false;
    const okRes = Maybe.gen(function* () {
      const n = yield* Maybe.unwrap(just(7));
      const s = yield* Maybe.unwrap(just("px"));
      return `${n}${s}`;
    });
    expect(okRes).toEqual(just("7px"));

    const aborted = Maybe.gen(function* () {
      const n = yield* Maybe.unwrap(just(7));
      const s = yield* Maybe.unwrap(nothing<string>());
      reachedAfterNothing = true;
      return `${n}${s}`;
    });
    expect(aborted).toEqual(nothing());
    expect(reachedAfterNothing).toBe(false);
  });
});
