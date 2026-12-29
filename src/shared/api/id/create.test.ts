import { describe, expect, it } from "vitest";
import { createId } from "./create";

describe("createId", () => {
  it("generates distinct non-empty IDs", () => {
    const a = createId();
    const b = createId();
    expect(a.length).toBeGreaterThan(0);
    expect(a).not.toBe(b);
  });
});
