import { describe, expect, it, vi } from "vitest";
import { just, nothing } from "../../../../shared/model";
import { NDLOCR_ASSETS } from "../../config/assets";
import type { ModelKey } from "../../model/types";
import {
  extractInputHW,
  getInputMeta,
  loadSession,
  type OrtSession,
  type SessionEnv,
} from "./session";

function createSession(inputNames: readonly string[], inputMetadata?: unknown): OrtSession {
  return { inputNames, outputNames: [], inputMetadata, run: () => Promise.resolve({}) };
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
    },
    ort: { env: ortEnv, Tensor: vi.fn(), InferenceSession: { create } },
    wasm: { paths: "chrome-extension://x/ort/", canShareMemory: true, hardwareConcurrency: 8 },
  };
  return { env, ortEnv, removeEntry };
}

const ignoreProgress = (): void => {};
const NULL: unknown = JSON.parse("null");

describe("getInputMeta", () => {
  it("finds the input by its key in a record, and by its name in an array", () => {
    const meta = { type: "int32" };
    expect(getInputMeta(createSession([], { size: meta }), "size")).toEqual(just(meta));
    expect(
      getInputMeta(createSession([], [{ name: "image" }, { name: "size", type: "int32" }]), "size"),
    ).toEqual(just({ name: "size", type: "int32" }));
  });

  it("has nothing for metadata that is missing, malformed, or without that input", () => {
    for (const metadata of [
      undefined,
      NULL,
      "size",
      7,
      {},
      { other: { type: "int32" } },
      { size: "int32" },
      { size: NULL },
      [],
      [NULL, "size", { name: "other" }],
    ]) {
      expect(getInputMeta(createSession([], metadata), "size"), JSON.stringify(metadata)).toEqual(
        nothing(),
      );
    }
  });
});

describe("extractInputHW", () => {
  it("reads height and width from a four-part shape, under either name", () => {
    expect(
      extractInputHW(createSession(["x"], { x: { shape: [1, 3, 16, 384] } }), 24, 256),
    ).toEqual({ h: 16, w: 384 });
    expect(
      extractInputHW(createSession(["x"], [{ name: "x", dimensions: [1, 3, 800, 640] }]), 1, 1),
    ).toEqual({ h: 800, w: 640 });
  });

  it("falls back when there is no input, no metadata, or a size that is not a positive number", () => {
    const fallback = { h: 24, w: 256 };
    for (const session of [
      createSession([], { x: { shape: [1, 3, 16, 384] } }),
      createSession(["x"]),
      createSession(["x"], { y: { shape: [1, 3, 16, 384] } }),
      createSession(["x"], { x: {} }),
      createSession(["x"], { x: { shape: [3, 16, 384] } }),
      createSession(["x"], { x: { shape: [1, 1, 3, 16, 384] } }),
      createSession(["x"], { x: { shape: [1, 3, "height", 384] } }),
      createSession(["x"], { x: { shape: [1, 3, 0, 384] } }),
      createSession(["x"], { x: { shape: [1, 3, 16, -1] } }),
      createSession(["x"], { x: { shape: "1x3x16x384" } }),
    ]) {
      expect(extractInputHW(session, 24, 256), JSON.stringify(session.inputMetadata)).toEqual(
        fallback,
      );
    }
  });
});

describe("loadSession", () => {
  it("sets up ONNX Runtime, creates the session once, and hands the same one back afterwards", async () => {
    const session = createSession(["x"]);
    const create = vi.fn().mockResolvedValue(session);
    const { env, ortEnv } = createCachedEnv("parseq30", create);
    const progress = vi.fn();

    expect(await loadSession("parseq30", "モデル", progress, env)).toBe(session);
    expect(await loadSession("parseq30", "モデル", progress, env)).toBe(session);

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

  it("creates one session for calls that arrive while the first is still loading", async () => {
    const session = createSession(["x"]);
    const create = vi.fn().mockResolvedValue(session);
    const { env } = createCachedEnv("parseq50", create);

    const loaded = await Promise.all([
      loadSession("parseq50", "モデル", ignoreProgress, env),
      loadSession("parseq50", "モデル", ignoreProgress, env),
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
    const { env, removeEntry } = createCachedEnv("parseq100", create);
    const progress = vi.fn();

    expect(await loadSession("parseq100", "モデル", progress, env)).toBe(session);

    expect(create).toHaveBeenCalledTimes(2);
    expect(removeEntry.mock.calls).toEqual([[NDLOCR_ASSETS.parseq100.file]]);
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
