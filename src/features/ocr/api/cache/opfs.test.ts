import { describe, expect, it, vi } from "vitest";
import { err } from "../../../../shared/model";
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
function emptyCache(write: () => Promise<void> = () => Promise.resolve()) {
  const removeEntry = vi.fn().mockResolvedValue(undefined);
  const move = vi.fn().mockResolvedValue(undefined);
  const abort = vi.fn().mockResolvedValue(undefined);
  const writes = vi.fn(write);
  const part = {
    createWritable: () => Promise.resolve({ write: writes, close: () => Promise.resolve(), abort }),
    getFile: () => Promise.resolve({ arrayBuffer: () => Promise.resolve(new ArrayBuffer(4)) }),
    move,
  };
  const dir = {
    getFileHandle: (_name: string, options?: { readonly create?: boolean }) =>
      options?.create ? Promise.resolve(part) : Promise.reject(new Error("not found")),
    removeEntry,
  };
  const getDirectory = vi.fn().mockResolvedValue({
    getDirectoryHandle: vi.fn().mockResolvedValue(dir),
  });
  return { getDirectory, removeEntry, move, abort, writes };
}

/** A response of four bytes, all at once; `length` is what its header claims. */
const wholeResponse = (length = "4") => ({
  ok: true,
  headers: { get: () => length },
  body: undefined,
  arrayBuffer: () => Promise.resolve(new ArrayBuffer(4)),
});

/** The digest of every download is all zeros, which `sha256` of sixty-four zeros names. */
const zeroDigest = { subtle: { digest: () => Promise.resolve(new ArrayBuffer(32)) } };
const MATCHING = "0".repeat(64);

const readTooMuch = () =>
  Promise.resolve({ done: false, value: { byteLength: 80 * 1024 * 1024 + 1 } });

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
    ).resolves.toEqual(
      err({ kind: "assetUnavailable", file: "model.onnx", reason: "fetchFailed" }),
    );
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
    ).resolves.toEqual(
      err({ kind: "assetUnavailable", file: "model.onnx", reason: "fetchTimedOut" }),
    );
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
    await expect(loadOpfsBytes(asset, ignoreRatio, env)).resolves.toEqual(
      err({ kind: "assetUnavailable", file: "model.onnx", reason: "hashMismatch" }),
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
    ).resolves.toEqual(
      err({ kind: "assetUnavailable", file: "model.onnx", reason: "fetchFailed" }),
    );
  });

  it("moves a download that passes its check into the cache, and tries no other source", async () => {
    const fetchAsset = vi.fn().mockResolvedValue(wholeResponse());
    const { getDirectory, removeEntry, move } = emptyCache();
    const env = { ...createFetchEnv(getDirectory, fetchAsset), crypto: zeroDigest };
    const ratios: number[] = [];
    const bytes = await loadOpfsBytes({ ...asset, sha256: MATCHING }, (r) => ratios.push(r), env);
    expect(bytes.ok && bytes.value.byteLength).toBe(4);
    expect(fetchAsset).toHaveBeenCalledTimes(1);
    expect(move).toHaveBeenCalledWith("model.onnx");
    expect(removeEntry).not.toHaveBeenCalled();
    expect(ratios).toEqual([1]);
    expect(env.downloads.size).toBe(0);
  });

  it("goes on to the next source when one fails, and removes what the failed one wrote", async () => {
    const fetchAsset = vi
      .fn()
      .mockResolvedValueOnce({ ...wholeResponse(), ok: false })
      .mockResolvedValueOnce(wholeResponse());
    const { getDirectory, removeEntry, move } = emptyCache();
    const env = { ...createFetchEnv(getDirectory, fetchAsset), crypto: zeroDigest };
    await loadOpfsBytes({ ...asset, sha256: MATCHING }, ignoreRatio, env);
    expect(fetchAsset).toHaveBeenCalledTimes(2);
    expect(removeEntry.mock.calls).toEqual([["model.onnx.part"]]);
    expect(move).toHaveBeenCalledTimes(1);
  });

  it("reads a streamed download piece by piece and reports how far it is", async () => {
    const pieces = [new Uint8Array(1), new Uint8Array(3)];
    const read = vi.fn(() => {
      const value = pieces.shift();
      return Promise.resolve(value ? { done: false, value } : { done: true, value: undefined });
    });
    const response = { ...wholeResponse(), body: { getReader: () => ({ read }) } };
    const { getDirectory, writes } = emptyCache();
    const env = {
      ...createFetchEnv(getDirectory, vi.fn().mockResolvedValue(response)),
      crypto: zeroDigest,
    };
    const ratios: number[] = [];
    await loadOpfsBytes({ ...asset, sha256: MATCHING }, (r) => ratios.push(r), env);
    expect(writes).toHaveBeenCalledTimes(2);
    expect(ratios).toEqual([0.25, 1]);
  });

  it("writes nothing of an asset whose header claims more than the size allowed", async () => {
    const fetchAsset = vi.fn().mockResolvedValue(wholeResponse(String(80 * 1024 * 1024 + 1)));
    const { getDirectory, writes, move } = emptyCache();
    const env = { ...createFetchEnv(getDirectory, fetchAsset), crypto: zeroDigest };
    await expect(loadOpfsBytes({ ...asset, sha256: MATCHING }, ignoreRatio, env)).resolves.toEqual(
      err({ kind: "assetUnavailable", file: "model.onnx", reason: "fetchFailed" }),
    );
    expect(writes).not.toHaveBeenCalled();
    expect(move).not.toHaveBeenCalled();
  });

  it("stops a streamed download that grows past the size allowed, and cancels its reader", async () => {
    const cancel = vi.fn().mockResolvedValue(undefined);
    const response = {
      ...wholeResponse("0"),
      body: { getReader: () => ({ read: readTooMuch, cancel }) },
    };
    const { getDirectory, writes, removeEntry } = emptyCache();
    const env = {
      ...createFetchEnv(getDirectory, vi.fn().mockResolvedValue(response)),
      crypto: zeroDigest,
    };
    await expect(loadOpfsBytes({ ...asset, sha256: MATCHING }, ignoreRatio, env)).resolves.toEqual(
      err({ kind: "assetUnavailable", file: "model.onnx", reason: "fetchFailed" }),
    );
    expect(cancel).toHaveBeenCalledTimes(2);
    expect(writes).not.toHaveBeenCalled();
    expect(removeEntry).toHaveBeenCalledWith("model.onnx.part");
  });

  it("aborts the file and removes it when a write fails", async () => {
    const fetchAsset = vi.fn().mockResolvedValue(wholeResponse());
    const { getDirectory, abort, removeEntry, move } = emptyCache(() =>
      Promise.reject(new Error("disk full")),
    );
    const env = { ...createFetchEnv(getDirectory, fetchAsset), crypto: zeroDigest };
    await expect(loadOpfsBytes({ ...asset, sha256: MATCHING }, ignoreRatio, env)).resolves.toEqual(
      err({ kind: "assetUnavailable", file: "model.onnx", reason: "fetchFailed" }),
    );
    expect(abort).toHaveBeenCalledTimes(2);
    expect(removeEntry.mock.calls).toEqual([["model.onnx.part"], ["model.onnx.part"]]);
    expect(move).not.toHaveBeenCalled();
  });
});
