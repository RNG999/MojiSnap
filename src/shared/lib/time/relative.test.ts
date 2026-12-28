import { describe, expect, it, vi } from "vitest";
import { formatRelativeTime } from "./relative";

describe("formatRelativeTime", () => {
  it("formats relative timestamps across buckets", () => {
    vi.useFakeTimers();
    const now = 1_700_000_000_000;
    vi.setSystemTime(now);
    expect(formatRelativeTime(now - 5_000)).toBe("たった今");
    expect(formatRelativeTime(now - 30_000)).toBe("30秒前");
    expect(formatRelativeTime(now - 5 * 60_000)).toBe("5分前");
    expect(formatRelativeTime(now - 3 * 3600_000)).toBe("3時間前");
    expect(formatRelativeTime(now - 2 * 86400_000)).toBe("2日前");
    vi.useRealTimers();
  });
});
