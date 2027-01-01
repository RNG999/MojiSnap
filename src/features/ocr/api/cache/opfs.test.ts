import { afterEach, describe, expect, it, vi } from "vitest";
import { loadOpfsBytes, removeOpfsEntry, type FetchResourceEnv } from "./opfs";

function createFetchEnv(getDirectory: () => Promise<FileSystemDirectoryHandle>): FetchResourceEnv {
  return {
    timeoutMs: 1_000,
    crypto: { subtle: { digest: () => Promise.reject(new Error("no digest is expected")) } },
    navigator: { storage: { getDirectory } },
  };
}
const FETCH_ENV = createFetchEnv(() => Promise.reject(new Error("no storage is expected")));
const ignoreRatio = (): void => {};

describe("model-cache (Handler security boundaries)", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("rejects path traversal and unsafe filenames", async () => {
    await expect(removeOpfsEntry("../evil.onnx", FETCH_ENV)).rejects.toThrow(
      "不正なキャッシュファイル名",
    );
    await expect(removeOpfsEntry("dir/file.onnx", FETCH_ENV)).rejects.toThrow(
      "不正なキャッシュファイル名",
    );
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
    const getDirectory = vi.fn().mockResolvedValue({
      getDirectoryHandle: vi.fn().mockResolvedValue(mockDir),
    });

    await expect(
      loadOpfsBytes(
        {
          file: "evil.onnx",
          urls: ["https://evil.example.com/model.onnx"],
          sha256: "0".repeat(64),
        },
        ignoreRatio,
        createFetchEnv(getDirectory),
      ),
    ).rejects.toThrow("取得に失敗しました");
    expect(getDirectory).toHaveBeenCalledTimes(1);
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
