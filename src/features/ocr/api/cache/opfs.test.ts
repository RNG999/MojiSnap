import { afterEach, describe, expect, it, vi } from "vitest";
import { loadOpfsBytes, removeOpfsEntry } from "./opfs";

const FETCH_ENV = { timeoutMs: 1_000 };
const ignoreRatio = (): void => {};

describe("model-cache (Handler security boundaries)", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("rejects path traversal and unsafe filenames", async () => {
    await expect(removeOpfsEntry("../evil.onnx")).rejects.toThrow("不正なキャッシュファイル名");
    await expect(removeOpfsEntry("dir/file.onnx")).rejects.toThrow("不正なキャッシュファイル名");
    await expect(
      loadOpfsBytes(
        {
          file: "../bad.onnx",
          urls: ["https://raw.githubusercontent.com/ndl-lab/ndlocr-lite/2.0.0/src/x"],
          sha256: "0".repeat(64),
        },
        ignoreRatio,
        FETCH_ENV,
      ),
    ).rejects.toThrow("不正なキャッシュファイル名");
  });

  it("rejects disallowed asset hosts without performing fetch", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const mockDir = {
      getFileHandle: vi.fn().mockRejectedValue(new Error("not found")),
      removeEntry: vi.fn().mockResolvedValue(undefined),
    };
    const mockStorage = {
      getDirectory: vi.fn().mockResolvedValue({
        getDirectoryHandle: vi.fn().mockResolvedValue(mockDir),
      }),
    };
    vi.stubGlobal("navigator", { storage: mockStorage });

    await expect(
      loadOpfsBytes(
        {
          file: "evil.onnx",
          urls: ["https://evil.example.com/model.onnx"],
          sha256: "0".repeat(64),
        },
        ignoreRatio,
        FETCH_ENV,
      ),
    ).rejects.toThrow("取得に失敗しました");
    expect(fetchSpy).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});
