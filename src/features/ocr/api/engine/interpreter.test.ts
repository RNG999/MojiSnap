import { describe, expect, it, vi } from "vitest";
import { createOrtOcrInterpreter } from "./interpreter";

const dummyCanvas = { width: 100, height: 40 } as HTMLCanvasElement;

describe("createOrtOcrInterpreter (Handler boundary)", () => {
  it("rejects with AbortError when isCancelled returns true", async () => {
    const handler = createOrtOcrInterpreter({
      canvas: dummyCanvas,
      fetchTimeoutMs: 5_000,
      jobTimeoutMs: 60_000,
      onProgress: () => {},
      isCancelled: () => true,
    });
    await expect(handler.CheckAbort({ kind: "CheckAbort" })).rejects.toMatchObject({
      name: "AbortError",
    });
  });

  it("rejects with timeout error when jobTimeoutMs Coeffect budget is exceeded", async () => {
    vi.useFakeTimers();
    const base = 1_700_000_000_000;
    vi.setSystemTime(base);

    const handler = createOrtOcrInterpreter({
      canvas: dummyCanvas,
      fetchTimeoutMs: 5_000,
      jobTimeoutMs: 1_000,
      onProgress: () => {},
      isCancelled: () => false,
    });
    await expect(handler.CheckAbort({ kind: "CheckAbort" })).resolves.toBeUndefined();

    vi.setSystemTime(base + 1_500);
    await expect(handler.CheckAbort({ kind: "CheckAbort" })).rejects.toThrow("タイムアウト");
    vi.useRealTimers();
  });
});
