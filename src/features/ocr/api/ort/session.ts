import { fromUndefined, maybe, nothing, type Maybe } from "../../../../shared/model";
import { NDLOCR_ASSETS, type OcrAssetSpec } from "../../config/assets";
import type { ModelKey, ProgressCallback } from "../../model/types";
import { loadOpfsBytes, removeOpfsEntry, type FetchResourceEnv } from "../cache/opfs";

export interface OrtTensor {
  readonly data: Float32Array | Int32Array | BigInt64Array;
  readonly dims: readonly number[];
  readonly type: string;
}

export interface OrtSession {
  readonly inputNames: readonly string[];
  readonly outputNames: readonly string[];
  readonly inputMetadata?: unknown;
  readonly run: (feeds: Record<string, OrtTensor>) => Promise<Record<string, OrtTensor>>;
}

interface OrtGlobal {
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
    data: Float32Array | Int32Array | BigInt64Array,
    dims: number[],
  ) => OrtTensor;
  readonly InferenceSession: {
    readonly create: (
      buffer: Uint8Array,
      options: { executionProviders: string[]; graphOptimizationLevel: string },
    ) => Promise<OrtSession>;
  };
}

interface InputMeta {
  readonly name?: string;
  readonly shape?: unknown;
  readonly dimensions?: unknown;
  readonly type?: string;
}

declare const ort: OrtGlobal;

const MAX_WASM_THREADS = 4;

const sessions = new Map<ModelKey, OrtSession>();
const pendingSessions = new Map<ModelKey, Promise<OrtSession>>();

function decideWasmThreadCount(): number {
  const canThread =
    globalThis.crossOriginIsolated === true && typeof SharedArrayBuffer === "function";
  if (!canThread) {
    return 1;
  }
  const cores =
    typeof navigator !== "undefined" && Number.isFinite(navigator.hardwareConcurrency)
      ? navigator.hardwareConcurrency
      : 2;
  return Math.max(1, Math.min(MAX_WASM_THREADS, Math.floor(cores)));
}

function configureOrt(): void {
  ort.env.wasm.wasmPaths = chrome.runtime.getURL("vendor/ort/");
  ort.env.wasm.numThreads = decideWasmThreadCount();
  ort.env.wasm.simd = true;
  ort.env.logLevel = "error";
}

export function createOrtTensor(
  type: "float32" | "int32" | "int64",
  data: Float32Array | Int32Array | BigInt64Array,
  dims: number[],
): OrtTensor {
  return new ort.Tensor(type, data, dims);
}

function isInputMeta(value: unknown): value is InputMeta {
  return typeof value === "object" && Boolean(value);
}

export function getInputMeta(session: OrtSession, inputName: string): Maybe<InputMeta> {
  const raw: unknown = session.inputMetadata;
  if (!isInputMeta(raw)) {
    return nothing();
  }
  if (Array.isArray(raw)) {
    return fromUndefined(
      raw.find((entry): entry is InputMeta => isInputMeta(entry) && entry.name === inputName),
    );
  }
  const found = Object.entries(raw).find(([key]) => key === inputName)?.[1];
  return fromUndefined(isInputMeta(found) ? found : undefined);
}

export function extractInputHW(
  session: OrtSession,
  fallbackH: number,
  fallbackW: number,
): { readonly h: number; readonly w: number } {
  const inputName = session.inputNames[0];
  const meta = inputName ? getInputMeta(session, inputName) : nothing();
  return maybe(
    { h: fallbackH, w: fallbackW },
    (m) => {
      const shape = m.shape ?? m.dimensions;
      if (Array.isArray(shape) && shape.length === 4) {
        const h = Number(shape[2]);
        const w = Number(shape[3]);
        if (Number.isFinite(h) && h > 0 && Number.isFinite(w) && w > 0) {
          return { h, w };
        }
      }
      return { h: fallbackH, w: fallbackW };
    },
    meta,
  );
}

async function createSessionWithSelfHeal(
  asset: OcrAssetSpec,
  label: string,
  onProgress: ProgressCallback,
  env: FetchResourceEnv,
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
    await removeOpfsEntry(asset.file);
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
  env: FetchResourceEnv,
): Promise<OrtSession> {
  const cached = sessions.get(key);
  if (cached) {
    return cached;
  }
  const pending = pendingSessions.get(key);
  if (pending) {
    return await pending;
  }

  const promise = (async (): Promise<OrtSession> => {
    configureOrt();
    const session = await createSessionWithSelfHeal(NDLOCR_ASSETS[key], label, onProgress, env);
    sessions.set(key, session);
    return session;
  })().finally(() => {
    pendingSessions.delete(key);
  });

  pendingSessions.set(key, promise);
  return await promise;
}
