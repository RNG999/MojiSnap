import { describe, expect, it } from "vitest";
import { flatMapMaybe, fromOptional, getOrElse, just, mapMaybe, nothing } from "./maybe";

describe("Maybe", () => {
  it("constructs and transforms just and nothing values", () => {
    expect(fromOptional(undefined)).toEqual({ kind: "nothing" });
    expect(fromOptional(42)).toEqual({ kind: "just", value: 42 });
    expect(mapMaybe(just(3), (n) => n * 2)).toEqual(just(6));
    expect(mapMaybe(nothing<number>(), (n) => n * 2)).toEqual(nothing());
    expect(flatMapMaybe(just(3), (n) => (n > 0 ? just(n + 1) : nothing()))).toEqual(just(4));
    expect(getOrElse(just("ok"), "fallback")).toBe("ok");
    expect(getOrElse(nothing<string>(), "fallback")).toBe("fallback");
  });
});
