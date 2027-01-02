import { NDLOCR_ASSETS, type OcrAssetSpec } from "../../config/assets";
import type { ModelKey, ProgressCallback } from "../../model/types";
import { decideWasmThreadCount, type WasmThreadFacts } from "../../lib/wasm/threads";
import {
  loadOpfsBytes,
  removeOpfsEntry,
  type FetchResourceEnv,
  type LoadResult,
} from "../cache/opfs";
import type { AssetFailure } from "../../../../entities/ocr";
import { settle } from "../../../../shared/api";
import { ok, type Result } from "../../../../shared/model";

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

/** A session ready to run, or why its model could not be fetched. */
export type SessionResult = Result<OrtSession, AssetFailure>;

export interface SessionCache {
  readonly loaded: Map<ModelKey, OrtSession>;
  readonly loading: Map<ModelKey, Promise<SessionResult>>;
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
): Promise<SessionResult> {
  const loadBytes = (): Promise<LoadResult> =>
    loadOpfsBytes(
      asset,
      (p) => {
        onProgress(`${label}を取得中...`, p);
      },
      env,
    );

  const create = (bytes: ArrayBuffer): Promise<OrtSession> =>
    ort.InferenceSession.create(new Uint8Array(bytes), {
      executionProviders: ["wasm"],
      graphOptimizationLevel: "all",
    });

  const bytes = await loadBytes();
  if (!bytes.ok) {
    return bytes;
  }
  onProgress(`${label}を初期化中...`, 0);
  const first = await settle(() => create(bytes.value));
  if (first.ok) {
    return first;
  }
  await removeOpfsEntry(asset.file, env);
  const freshBytes = await loadBytes();
  if (!freshBytes.ok) {
    return freshBytes;
  }
  onProgress(`${label}を再初期化中...`, 0);
  return ok(await create(freshBytes.value));
}

export async function loadSession(
  key: ModelKey,
  label: string,
  onProgress: ProgressCallback,
  env: SessionEnv,
): Promise<SessionResult> {
  const { loaded, loading } = env.sessions;
  const cached = loaded.get(key);
  if (cached) {
    return ok(cached);
  }
  const pending = loading.get(key);
  if (pending) {
    return await pending;
  }

  const promise = (async (): Promise<SessionResult> => {
    configureOrt(env);
    const session = await createSessionWithSelfHeal(NDLOCR_ASSETS[key], label, onProgress, env);
    if (session.ok) {
      loaded.set(key, session.value);
    }
    return session;
  })().finally(() => {
    loading.delete(key);
  });

  loading.set(key, promise);
  return await promise;
}
