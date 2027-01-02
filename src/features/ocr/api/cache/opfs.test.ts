import { describe, expect, it, vi } from "vitest";
import { loadOpfsBytes, removeOpfsEntry, type FetchResourceEnv } from "./opfs";

function unexpectedFetch(): never {
  throw new Error("no fetch is expected");
}

function createFetchEnv(
  getDirectory: () => Promise<FileSystemDirectoryHandle>,
  fetchAsset: FetchResourceEnv["fetchAsset"] = unexpectedFetch,
): FetchResourceEnv {
  return {
    timeoutMs: 1_000,
    fetchAsset,
    crypto: { subtle: { digest: () => Promise.reject(new Error("no digest is expected")) } },
    navigator: { storage: { getDirectory } },
    downloads: new Map(),
  };
}
const FETCH_ENV = createFetchEnv(() => Promise.reject(new Error("no storage is expected")));
const ignoreRatio = (): void => {};

describe("model-cache (Handler security boundaries)", () => {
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

  it("fails when the fetch it was given refuses every url of the asset", async () => {
    const fetchAsset = vi.fn().mockRejectedValue(new Error("refused"));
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
          file: "model.onnx",
          urls: ["https://lab.ndl.go.jp/a.onnx", "https://lab.ndl.go.jp/b.onnx"],
          sha256: "0".repeat(64),
        },
        ignoreRatio,
        createFetchEnv(getDirectory, fetchAsset),
      ),
    ).rejects.toThrow("取得に失敗しました");
    expect(getDirectory).toHaveBeenCalledTimes(1);
    expect(fetchAsset.mock.calls).toEqual([
      ["https://lab.ndl.go.jp/a.onnx", 1_000],
      ["https://lab.ndl.go.jp/b.onnx", 1_000],
    ]);
  });
});
