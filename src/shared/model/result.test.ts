import { describe, expect, it } from "vitest";
import { err, ok } from "./result";

describe("Result", () => {
  it("constructs ok and err variants", () => {
    expect(ok(42)).toEqual({ ok: true, value: 42 });
    expect(err("boom")).toEqual({ ok: false, error: "boom" });
  });
});
