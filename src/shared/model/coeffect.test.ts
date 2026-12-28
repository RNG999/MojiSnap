import { describe, expect, it } from "vitest";
import { needing } from "./coeffect";

describe("needing (Coeffect)", () => {
  it("projects required resource slice from environment", () => {
    interface Env {
      readonly timeoutMs: number;
      readonly label: string;
    }
    const timeoutCoeffect = needing<Env>()(["timeoutMs"], ({ timeoutMs }) => timeoutMs * 2);
    expect(timeoutCoeffect.keys).toEqual(["timeoutMs"]);
    expect(timeoutCoeffect.project({ timeoutMs: 500 })).toBe(1000);
  });
});
