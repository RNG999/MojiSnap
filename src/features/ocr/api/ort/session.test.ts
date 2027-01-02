import { describe, expect, it, vi } from "vitest";
import { NDLOCR_ASSETS } from "../../config/assets";
import type { ModelKey } from "../../model/types";
import { createSessionCache, loadSession, type OrtSession, type SessionEnv } from "./session";

function createSession(inputNames: readonly string[]): OrtSession {
  return { inputNames, outputNames: [], run: () => Promise.resolve({}) };
}

function sha256Bytes(hex: string): ArrayBuffer {
  const bytes = new Uint8Array(hex.length / 2);
  bytes.forEach((_, i) => {
    bytes[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  });
  return bytes.buffer;
}

/** An OPFS that already holds the model, and a digest that says its bytes are the expected ones. */
function createCachedEnv(key: ModelKey, create: SessionEnv["ort"]["InferenceSession"]["create"]) {
  const removeEntry = vi.fn().mockResolvedValue(undefined);
  const cacheDir = {
    getFileHandle: vi.fn().mockResolvedValue({
      getFile: () =>
        Promise.resolve({ size: 3, arrayBuffer: () => Promise.resolve(new ArrayBuffer(3)) }),
    }),
    removeEntry,
  };
  const wasm = { wasmPaths: "", numThreads: 0, simd: false };
  const ortEnv = { wasm, logLevel: "" };
  const env: SessionEnv = {
    fetchEnv: {
      timeoutMs: 1_000,
      fetchAsset: () => Promise.reject(new Error("no fetch is expected")),
      crypto: {
        subtle: { digest: () => Promise.resolve(sha256Bytes(NDLOCR_ASSETS[key].sha256)) },
      },
      navigator: {
        storage: {
          getDirectory: vi.fn().mockResolvedValue({
            getDirectoryHandle: vi.fn().mockResolvedValue(cacheDir),
          }),
        },
      },
      downloads: new Map(),
    },
    sessions: createSessionCache(),
    ort: { env: ortEnv, Tensor: vi.fn(), InferenceSession: { create } },
    wasm: { paths: "chrome-extension://x/ort/", canShareMemory: true, hardwareConcurrency: 8 },
  };
  return { env, ortEnv, removeEntry };
}

const ignoreProgress = (): void => {};

describe("loadSession", () => {
  it("sets up ONNX Runtime, creates the session once, and hands the same one back afterwards", async () => {
    const session = createSession(["x"]);
    const create = vi.fn().mockResolvedValue(session);
    const { env, ortEnv } = createCachedEnv("deim", create);
    const progress = vi.fn();

    expect(await loadSession("deim", "モデル", progress, env)).toBe(session);
    expect(await loadSession("deim", "モデル", progress, env)).toBe(session);

    expect(create).toHaveBeenCalledTimes(1);
    expect(create.mock.calls[0]?.[1]).toEqual({
      executionProviders: ["wasm"],
      graphOptimizationLevel: "all",
    });
    expect(ortEnv).toEqual({
      wasm: { wasmPaths: "chrome-extension://x/ort/", numThreads: 4, simd: true },
      logLevel: "error",
    });
    expect(progress).toHaveBeenCalledWith("モデルを初期化中...", 0);
  });

  it("keeps a session in the cache it was given, and in no other", async () => {
    const create = vi.fn().mockImplementation(() => Promise.resolve(createSession(["x"])));
    const { env } = createCachedEnv("deim", create);
    const other = { ...env, sessions: createSessionCache() };

    const first = await loadSession("deim", "モデル", ignoreProgress, env);
    const second = await loadSession("deim", "モデル", ignoreProgress, other);

    expect(second).not.toBe(first);
    expect(await loadSession("deim", "モデル", ignoreProgress, env)).toBe(first);
    expect(create).toHaveBeenCalledTimes(2);
  });

  it("creates one session for calls that arrive while the first is still loading", async () => {
    const session = createSession(["x"]);
    const create = vi.fn().mockResolvedValue(session);
    const { env } = createCachedEnv("deim", create);

    const loaded = await Promise.all([
      loadSession("deim", "モデル", ignoreProgress, env),
      loadSession("deim", "モデル", ignoreProgress, env),
    ]);

    expect(loaded).toEqual([session, session]);
    expect(create).toHaveBeenCalledTimes(1);
  });

  it("drops the cached file and tries once more when the session cannot be created from it", async () => {
    const session = createSession(["x"]);
    const create = vi
      .fn()
      .mockRejectedValueOnce(new Error("broken model"))
      .mockResolvedValue(session);
    const { env, removeEntry } = createCachedEnv("deim", create);
    const progress = vi.fn();

    expect(await loadSession("deim", "モデル", progress, env)).toBe(session);

    expect(create).toHaveBeenCalledTimes(2);
    expect(removeEntry.mock.calls).toEqual([[NDLOCR_ASSETS.deim.file]]);
    expect(progress).toHaveBeenCalledWith("モデルを再初期化中...", 0);
  });

  it("fails when the second try fails too, and does not keep the failure", async () => {
    const session = createSession(["x"]);
    const create = vi
      .fn()
      .mockRejectedValueOnce(new Error("broken model"))
      .mockRejectedValueOnce(new Error("still broken"))
      .mockResolvedValue(session);
    const { env } = createCachedEnv("deim", create);

    await expect(loadSession("deim", "モデル", ignoreProgress, env)).rejects.toThrow(
      "still broken",
    );
    expect(await loadSession("deim", "モデル", ignoreProgress, env)).toBe(session);
    expect(create).toHaveBeenCalledTimes(3);
  });
});
