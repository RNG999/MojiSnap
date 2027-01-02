import { NDLOCR_ASSETS, type OcrAssetSpec } from "../../config/assets";
import type { ModelKey, ProgressCallback } from "../../model/types";
import { decideWasmThreadCount, type WasmThreadFacts } from "../../lib/wasm/threads";
import { loadOpfsBytes, removeOpfsEntry, type FetchResourceEnv } from "../cache/opfs";

export interface OrtTensor {
  readonly data: Float32Array | BigInt64Array;
  readonly dims: readonly number[];
  readonly type: string;
}

export interface OrtSession {
  readonly inputNames: readonly string[];
  readonly outputNames: readonly string[];
  readonly run: (feeds: Record<string, OrtTensor>) => Promise<Record<string, OrtTensor>>;
}

export interface OrtGlobal {
  readonly env: {
    readonly wasm: {
      wasmPaths: string;
      numThreads: number;
      simd: boolean;
    };
    logLevel: string;
  };
  readonly Tensor: new (
    type: string,
    data: Float32Array | BigInt64Array,
    dims: number[],
  ) => OrtTensor;
  readonly InferenceSession: {
    readonly create: (
      buffer: Uint8Array,
      options: { executionProviders: string[]; graphOptimizationLevel: string },
    ) => Promise<OrtSession>;
  };
}

export interface SessionCache {
  readonly loaded: Map<ModelKey, OrtSession>;
  readonly loading: Map<ModelKey, Promise<OrtSession>>;
}

export function createSessionCache(): SessionCache {
  return { loaded: new Map(), loading: new Map() };
}

export interface SessionEnv {
  readonly fetchEnv: FetchResourceEnv;
  readonly ort: OrtGlobal;
  readonly wasm: WasmThreadFacts & { readonly paths: string };
  readonly sessions: SessionCache;
}

function configureOrt({ ort, wasm }: SessionEnv): void {
  ort.env.wasm.wasmPaths = wasm.paths;
  ort.env.wasm.numThreads = decideWasmThreadCount(wasm);
  ort.env.wasm.simd = true;
  ort.env.logLevel = "error";
}

export function createOrtTensor(
  ort: OrtGlobal,
  type: "float32" | "int64",
  data: Float32Array | BigInt64Array,
  dims: number[],
): OrtTensor {
  return new ort.Tensor(type, data, dims);
}

async function createSessionWithSelfHeal(
  asset: OcrAssetSpec,
  label: string,
  onProgress: ProgressCallback,
  { ort, fetchEnv: env }: SessionEnv,
): Promise<OrtSession> {
  const loadBytes = (): Promise<ArrayBuffer> =>
    loadOpfsBytes(
      asset,
      (p) => {
        onProgress(`${label}を取得中...`, p);
      },
      env,
    );

  const bytes = await loadBytes();
  onProgress(`${label}を初期化中...`, 0);
  try {
    return await ort.InferenceSession.create(new Uint8Array(bytes), {
      executionProviders: ["wasm"],
      graphOptimizationLevel: "all",
    });
  } catch {
    await removeOpfsEntry(asset.file, env);
    const freshBytes = await loadBytes();
    onProgress(`${label}を再初期化中...`, 0);
    return await ort.InferenceSession.create(new Uint8Array(freshBytes), {
      executionProviders: ["wasm"],
      graphOptimizationLevel: "all",
    });
  }
}

export async function loadSession(
  key: ModelKey,
  label: string,
  onProgress: ProgressCallback,
  env: SessionEnv,
): Promise<OrtSession> {
  const { loaded, loading } = env.sessions;
  const cached = loaded.get(key);
  if (cached) {
    return cached;
  }
  const pending = loading.get(key);
  if (pending) {
    return await pending;
  }

  const promise = (async (): Promise<OrtSession> => {
    configureOrt(env);
    const session = await createSessionWithSelfHeal(NDLOCR_ASSETS[key], label, onProgress, env);
    loaded.set(key, session);
    return session;
  })().finally(() => {
    loading.delete(key);
  });

  loading.set(key, promise);
  return await promise;
}
