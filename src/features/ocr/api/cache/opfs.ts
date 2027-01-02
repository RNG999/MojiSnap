import { just, nothing, type Maybe } from "../../../../shared/model";
import type { OcrAssetSpec } from "../../config/assets";
import type { FetchAsset } from "./hosts";

const CACHE_DIR_NAME = "mojisnap-ndlocr-v2";
export const DEFAULT_FETCH_TIMEOUT_MS = 30_000;
const MAX_ASSET_BYTES = 80 * 1024 * 1024;
const SAFE_FILENAME_RE = /^[A-Za-z0-9._-]+$/u;

export interface FetchResourceEnv {
  readonly timeoutMs: number;
  readonly fetchAsset: FetchAsset;
  readonly crypto: {
    readonly subtle: {
      readonly digest: (algorithm: "SHA-256", data: ArrayBuffer) => Promise<ArrayBuffer>;
    };
  };
  readonly navigator: {
    readonly storage: { readonly getDirectory: () => Promise<FileSystemDirectoryHandle> };
  };
  readonly downloads: Map<string, Promise<ArrayBuffer>>;
}

type MovableFileHandle = FileSystemFileHandle & {
  readonly move: (newName: string) => Promise<void>;
};

function assertSafeFileName(fileName: string): void {
  if (!SAFE_FILENAME_RE.test(fileName) || fileName.includes("..")) {
    throw new Error(`不正なキャッシュファイル名です: ${fileName}`);
  }
}

async function computeSha256Hex(buffer: ArrayBuffer, env: FetchResourceEnv): Promise<string> {
  const digest = await env.crypto.subtle.digest("SHA-256", buffer);
  const bytes = new Uint8Array(digest);
  let hex = "";
  for (const byte of bytes) {
    hex += byte.toString(16).padStart(2, "0");
  }
  return hex;
}

async function verifyIntegrity(
  buffer: ArrayBuffer,
  expectedSha256: string,
  env: FetchResourceEnv,
): Promise<boolean> {
  const actual = await computeSha256Hex(buffer, env);
  return actual === expectedSha256;
}

async function openCacheDir(env: FetchResourceEnv): Promise<FileSystemDirectoryHandle> {
  const root = await env.navigator.storage.getDirectory();
  return await root.getDirectoryHandle(CACHE_DIR_NAME, { create: true });
}

async function readVerifiedCache(
  dir: FileSystemDirectoryHandle,
  asset: OcrAssetSpec,
  env: FetchResourceEnv,
): Promise<Maybe<ArrayBuffer>> {
  try {
    const fileHandle = await dir.getFileHandle(asset.file);
    const file = await fileHandle.getFile();
    if (file.size <= 0 || file.size > MAX_ASSET_BYTES) {
      await dir.removeEntry(asset.file).catch(() => {});
      return nothing();
    }
    const buf = await file.arrayBuffer();
    if (await verifyIntegrity(buf, asset.sha256, env)) {
      return just(buf);
    }
    // 改ざん・破損キャッシュは即座に破棄して再取得へフォールバック
    await dir.removeEntry(asset.file).catch(() => {});
  } catch {
    // 未キャッシュ
  }
  return nothing();
}

async function writeStream(
  response: Response,
  writable: FileSystemWritableFileStream,
  total: number,
  onProgress: (ratio: number) => void,
): Promise<void> {
  if (total > MAX_ASSET_BYTES) {
    throw new Error("アセットサイズが許容上限を超えています");
  }
  if (response.body && typeof response.body.getReader === "function") {
    const reader = response.body.getReader();
    let loaded = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) {
        break;
      }
      loaded += value.byteLength;
      if (loaded > MAX_ASSET_BYTES) {
        await reader.cancel().catch(() => {});
        throw new Error("アセットサイズが許容上限を超えています");
      }
      await writable.write(value);
      if (total > 0) {
        onProgress(Math.min(1, loaded / total));
      }
    }
    return;
  }
  const buf = await response.arrayBuffer();
  if (buf.byteLength > MAX_ASSET_BYTES) {
    throw new Error("アセットサイズが許容上限を超えています");
  }
  await writable.write(buf);
  onProgress(1);
}

/** Why the last source tried gave no asset. */
type DownloadFailure = "timedOut" | "corrupted" | "unreachable";

const FAILURE_MESSAGES: Readonly<Record<DownloadFailure, (fileName: string) => string>> = {
  timedOut: (fileName) =>
    `モデル・設定（${fileName}）の取得がタイムアウトしました。ネットワーク接続を確認してください`,
  corrupted: (fileName) => `アセット（${fileName}）の SHA-256 整合性検証に失敗しました`,
  unreachable: (fileName) =>
    `モデル・設定（${fileName}）の取得に失敗しました。ネットワーク接続を確認してください`,
};

const isTimeout = (thrown: unknown): boolean =>
  thrown instanceof DOMException && thrown.name === "TimeoutError";

function hasMoveMethod(fileHandle: FileSystemFileHandle): fileHandle is MovableFileHandle {
  return "move" in fileHandle && typeof fileHandle.move === "function";
}

async function downloadAndVerify(
  dir: FileSystemDirectoryHandle,
  asset: OcrAssetSpec,
  onProgress: (ratio: number) => void,
  env: FetchResourceEnv,
): Promise<ArrayBuffer> {
  let lastFailure: DownloadFailure = "unreachable";

  for (const url of asset.urls) {
    const partName = `${asset.file}.part`;
    try {
      const response = await env.fetchAsset(url, env.timeoutMs);
      if (!response.ok) {
        throw new Error(`HTTP ${response.status} (${url})`);
      }

      const total = Number(response.headers.get("content-length")) || 0;
      const partHandle = await dir.getFileHandle(partName, {
        create: true,
      });
      const writable = await partHandle.createWritable();

      try {
        await writeStream(response, writable, total, onProgress);
        await writable.close();
      } catch (err) {
        await writable.abort().catch(() => {});
        await dir.removeEntry(partName).catch(() => {});
        throw err;
      }

      const partFile = await partHandle.getFile();
      const buf = await partFile.arrayBuffer();
      if (!(await verifyIntegrity(buf, asset.sha256, env))) {
        await dir.removeEntry(partName).catch(() => {});
        lastFailure = "corrupted";
        continue;
      }

      if (!hasMoveMethod(partHandle)) {
        throw new Error(`OPFS ファイル移動 API が利用できません (${asset.file})`);
      }
      await partHandle.move(asset.file);
      return buf;
    } catch (err) {
      await dir.removeEntry(partName).catch(() => {});
      lastFailure = isTimeout(err) ? "timedOut" : "unreachable";
    }
  }

  throw new Error(FAILURE_MESSAGES[lastFailure](asset.file));
}

export async function removeOpfsEntry(fileName: string, env: FetchResourceEnv): Promise<void> {
  assertSafeFileName(fileName);
  try {
    const dir = await openCacheDir(env);
    await dir.removeEntry(fileName);
  } catch {
    // すでに存在しない場合は無視
  }
}

export async function loadOpfsBytes(
  asset: OcrAssetSpec,
  onProgress: (ratio: number) => void,
  env: FetchResourceEnv,
): Promise<ArrayBuffer> {
  assertSafeFileName(asset.file);
  const dir = await openCacheDir(env);
  const cached = await readVerifiedCache(dir, asset, env);
  if (cached.kind === "just") {
    return cached.value;
  }

  const existing = env.downloads.get(asset.file);
  if (existing) {
    return await existing;
  }

  const promise = downloadAndVerify(dir, asset, onProgress, env).finally(() => {
    env.downloads.delete(asset.file);
  });
  env.downloads.set(asset.file, promise);
  return await promise;
}

export async function loadOpfsText(
  asset: OcrAssetSpec,
  onProgress: (ratio: number) => void,
  env: FetchResourceEnv,
): Promise<string> {
  const buf = await loadOpfsBytes(asset, onProgress, env);
  return new TextDecoder("utf-8").decode(buf);
}
