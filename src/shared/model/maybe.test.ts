import { describe, expect, it } from "vitest";
import { bind, fmap, fromMaybe, fromUndefined, just, maybe, nothing } from "./maybe";

describe("Maybe (Haskell Data.Maybe)", () => {
  it("supports just, nothing, maybe, fromMaybe, fmap, and bind", () => {
    expect(fromUndefined(undefined)).toEqual(nothing());
    expect(fromUndefined(42)).toEqual(just(42));
    expect(fmap((n: number) => n * 2, just(3))).toEqual(just(6));
    expect(fmap((n: number) => n * 2, nothing<number>())).toEqual(nothing());
    expect(bind(just(3), (n) => (n > 0 ? just(n + 1) : nothing()))).toEqual(just(4));
    expect(maybe("none", (n: number) => `v=${n}`, just(7))).toBe("v=7");
    expect(maybe("none", (n: number) => `v=${n}`, nothing<number>())).toBe("none");
    expect(fromMaybe("fallback", just("ok"))).toBe("ok");
    expect(fromMaybe("fallback", nothing<string>())).toBe("fallback");
  });
});
