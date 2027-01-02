import { describe, expect, it, vi } from "vitest";
import type { OcrAssetSpec } from "../../config/assets";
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

/** A cache with nothing in it, which takes a download and hands its bytes back. */
function emptyCache() {
  const removeEntry = vi.fn().mockResolvedValue(undefined);
  const part = {
    createWritable: () =>
      Promise.resolve({
        write: () => Promise.resolve(),
        close: () => Promise.resolve(),
        abort: () => Promise.resolve(),
      }),
    getFile: () => Promise.resolve({ arrayBuffer: () => Promise.resolve(new ArrayBuffer(4)) }),
  };
  const dir = {
    getFileHandle: (_name: string, options?: { readonly create?: boolean }) =>
      options?.create ? Promise.resolve(part) : Promise.reject(new Error("not found")),
    removeEntry,
  };
  const getDirectory = vi.fn().mockResolvedValue({
    getDirectoryHandle: vi.fn().mockResolvedValue(dir),
  });
  return { getDirectory, removeEntry };
}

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

  const asset: OcrAssetSpec = {
    file: "model.onnx",
    urls: ["https://lab.ndl.go.jp/a.onnx", "https://lab.ndl.go.jp/b.onnx"],
    sha256: "f".repeat(64),
  };

  it("says the fetch timed out when the last source tried did", async () => {
    const fetchAsset = vi
      .fn()
      .mockRejectedValueOnce(new Error("refused"))
      .mockRejectedValueOnce(new DOMException("too slow", "TimeoutError"));
    const { getDirectory } = emptyCache();
    await expect(
      loadOpfsBytes(asset, ignoreRatio, createFetchEnv(getDirectory, fetchAsset)),
    ).rejects.toThrow("モデル・設定（model.onnx）の取得がタイムアウトしました");
  });

  it("says the asset failed its check when the last source gave other bytes, and keeps none of them", async () => {
    const response = {
      ok: true,
      headers: { get: () => "4" },
      body: undefined,
      arrayBuffer: () => Promise.resolve(new ArrayBuffer(4)),
    };
    const fetchAsset = vi.fn().mockResolvedValue(response);
    const { getDirectory, removeEntry } = emptyCache();
    const env = {
      ...createFetchEnv(getDirectory, fetchAsset),
      crypto: { subtle: { digest: () => Promise.resolve(new ArrayBuffer(32)) } },
    };
    await expect(loadOpfsBytes(asset, ignoreRatio, env)).rejects.toThrow(
      "アセット（model.onnx）の SHA-256 整合性検証に失敗しました",
    );
    expect(fetchAsset).toHaveBeenCalledTimes(2);
    expect(removeEntry).toHaveBeenCalledWith("model.onnx.part");
  });

  it("says the asset could not be fetched when the last source refused, whatever an earlier one did", async () => {
    const fetchAsset = vi
      .fn()
      .mockRejectedValueOnce(new DOMException("too slow", "TimeoutError"))
      .mockRejectedValueOnce(new Error("refused"));
    const { getDirectory } = emptyCache();
    await expect(
      loadOpfsBytes(asset, ignoreRatio, createFetchEnv(getDirectory, fetchAsset)),
    ).rejects.toThrow("モデル・設定（model.onnx）の取得に失敗しました");
  });
});
