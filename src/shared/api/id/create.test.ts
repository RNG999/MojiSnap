import { describe, expect, it } from "vitest";
import { createId, type IdSource } from "./create";

describe("createId", () => {
  it("uses randomUUID when the page has it", () => {
    const source: IdSource = {
      crypto: { randomUUID: () => "uuid-1" },
      Date: { now: () => 0 },
      Math: { random: () => 0 },
    };
    expect(createId(source)).toBe("uuid-1");
  });

  it("builds the id from the clock and a random number on pages without randomUUID", () => {
    const insecurePage: IdSource = {
      crypto: {
        randomUUID: () => {
          throw new TypeError("crypto.randomUUID is not a function");
        },
      },
      Date: { now: () => 1700 },
      Math: { random: () => 0.5 },
    };
    expect(createId(insecurePage)).toBe("1700-i");
  });
});
