import { describe, expect, it } from "vitest";
import { isNewer, nextVersion } from "./version.mjs";

const day = (y, m, d) => new Date(y, m - 1, d);

describe("release/version.mjs", () => {
  it("starts at 1 each day and counts up within a day", () => {
    expect(nextVersion("2.1.0", day(2026, 12, 30))).toBe("2026.1230.1");
    expect(nextVersion("2026.1230.1", day(2026, 12, 30))).toBe("2026.1230.2");
    expect(nextVersion("2026.1230.9", day(2026, 12, 31))).toBe("2026.1231.1");
  });

  it("stays increasing across new year and when the clock is behind", () => {
    expect(nextVersion("2026.1231.3", day(2027, 1, 1))).toBe("2027.101.1");
    expect(nextVersion("2027.131.1", day(2027, 2, 1))).toBe("2027.201.1");
    expect(nextVersion("2026.1231.1", day(2026, 12, 30))).toBe("2026.1231.2");
  });

  it("compares numerically, not as text", () => {
    expect(isNewer("2026.1230.10", "2026.1230.9")).toBe(true);
    expect(isNewer("2026.1230.1", "2026.1230.1")).toBe(false);
    expect(isNewer("2026.930.1", "2026.1001.1")).toBe(false);
  });
});
