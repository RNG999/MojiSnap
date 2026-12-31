import { describe, expect, it } from "vitest";
import { formatRelativeTime } from "./relative";

describe("formatRelativeTime", () => {
  it("formats relative timestamps across buckets", () => {
    const now = 1_700_000_000_000;
    expect(formatRelativeTime(now - 5_000, now)).toBe("たった今");
    expect(formatRelativeTime(now - 30_000, now)).toBe("30秒前");
    expect(formatRelativeTime(now - 5 * 60_000, now)).toBe("5分前");
    expect(formatRelativeTime(now - 3 * 3600_000, now)).toBe("3時間前");
    expect(formatRelativeTime(now - 2 * 86400_000, now)).toBe("2日前");
  });

  it("reads a clock that is behind the timestamp, such as one not yet read, as just now", () => {
    expect(formatRelativeTime(1_700_000_000_000, 0)).toBe("たった今");
  });
});
