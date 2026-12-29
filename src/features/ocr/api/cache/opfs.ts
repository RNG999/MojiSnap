import { just, nothing, type Maybe } from "../../../../shared/model";
import { ALLOWED_ASSET_HOSTS, type OcrAssetSpec } from "../../config/assets";

const CACHE_DIR_NAME = "mojisnap-ndlocr-v2";
export const DEFAULT_FETCH_TIMEOUT_MS = 30_000;
const MAX_ASSET_BYTES = 80 * 1024 * 1024;
const SAFE_FILENAME_RE = /^[A-Za-z0-9._-]+$/u;

const inFlight = new Map<string, Promise<ArrayBuffer>>();

export interface FetchResourceEnv {
  readonly timeoutMs?: number;
  readonly signal?: AbortSignal;
}

type MovableFileHandle = FileSystemFileHandle & {
  readonly move: (newName: string) => Promise<void>;
};

function assertSafeFileName(fileName: string): void {
  if (!SAFE_FILENAME_RE.test(fileName) || fileName.includes("..")) {
    throw new Error(`不正なキャッシュファイル名です: ${fileName}`);
  }
}

function assertAllowedUrl(rawUrl: string): void {
  const parsed = new URL(rawUrl);
  if (parsed.protocol !== "https:" || !ALLOWED_ASSET_HOSTS.has(parsed.hostname)) {
    throw new Error(`許可されていないアセット取得元です: ${parsed.origin}`);
  }
}

async function computeSha256Hex(buffer: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", buffer);
  const bytes = new Uint8Array(digest);
  let hex = "";
  for (const byte of bytes) {
    hex += byte.toString(16).padStart(2, "0");
  }
  return hex;
}

async function verifyIntegrity(buffer: ArrayBuffer, expectedSha256: string): Promise<boolean> {
  const actual = await computeSha256Hex(buffer);
  return actual === expectedSha256;
}

async function getCacheDir(): Promise<FileSystemDirectoryHandle> {
  const root = await navigator.storage.getDirectory();
  return await root.getDirectoryHandle(CACHE_DIR_NAME, { create: true });
}

async function readVerifiedCache(
  dir: FileSystemDirectoryHandle,
  asset: OcrAssetSpec,
): Promise<Maybe<ArrayBuffer>> {
  try {
    const handle = await dir.getFileHandle(asset.file);
    const file = await handle.getFile();
    if (file.size <= 0 || file.size > MAX_ASSET_BYTES) {
      await dir.removeEntry(asset.file).catch(() => {});
      return nothing();
    }
    const buf = await file.arrayBuffer();
    if (await verifyIntegrity(buf, asset.sha256)) {
      return just(buf);
    }
    // 改ざん・破損キャッシュは即座に破棄して再取得へフォールバック
    await dir.removeEntry(asset.file).catch(() => {});
  } catch {
    // 未キャッシュ
  }
  return nothing();
}

function buildFetchSignal(env?: FetchResourceEnv): AbortSignal {
  const timeoutMs = env?.timeoutMs ?? DEFAULT_FETCH_TIMEOUT_MS;
  const timeoutSignal = AbortSignal.timeout(timeoutMs);
  if (!env?.signal) {
    return timeoutSignal;
  }
  return AbortSignal.any([env.signal, timeoutSignal]);
}

async function writeStream(
  res: Response,
  writable: FileSystemWritableFileStream,
  total: number,
  onProgress?: (ratio: number) => void,
): Promise<void> {
  if (total > MAX_ASSET_BYTES) {
    throw new Error("アセットサイズが許容上限を超えています");
  }
  if (res.body && typeof res.body.getReader === "function") {
    const reader = res.body.getReader();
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
      if (onProgress && total > 0) {
        onProgress(Math.min(1, loaded / total));
      }
    }
    return;
  }
  const buf = await res.arrayBuffer();
  if (buf.byteLength > MAX_ASSET_BYTES) {
    throw new Error("アセットサイズが許容上限を超えています");
  }
  await writable.write(buf);
  onProgress?.(1);
}

function formatFetchError(fileName: string, err: unknown): Error {
  if (err instanceof DOMException && err.name === "TimeoutError") {
    return new Error(
      `モデル・設定（${fileName}）の取得がタイムアウトしました。ネットワーク接続を確認してください`,
    );
  }
  if (err instanceof Error && err.message.includes("整合性")) {
    return err;
  }
  return new Error(
    `モデル・設定（${fileName}）の取得に失敗しました。ネットワーク接続を確認してください`,
  );
}

function hasMoveMethod(handle: FileSystemFileHandle): handle is MovableFileHandle {
  return "move" in handle && typeof handle.move === "function";
}

async function downloadAndVerify(
  dir: FileSystemDirectoryHandle,
  asset: OcrAssetSpec,
  onProgress?: (ratio: number) => void,
  env?: FetchResourceEnv,
): Promise<ArrayBuffer> {
  let lastError: unknown;

  for (const url of asset.urls) {
    if (env?.signal?.aborted) {
      const abortErr = new Error("cancelled");
      abortErr.name = "AbortError";
      throw abortErr;
    }
    const partName = `${asset.file}.part`;
    try {
      assertAllowedUrl(url);
      const res = await fetch(url, {
        mode: "cors",
        credentials: "omit",
        signal: buildFetchSignal(env),
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status} (${url})`);
      }

      const total = Number(res.headers.get("content-length")) || 0;
      const partHandle = await dir.getFileHandle(partName, {
        create: true,
      });
      const writable = await partHandle.createWritable();

      try {
        await writeStream(res, writable, total, onProgress);
        await writable.close();
      } catch (err) {
        await writable.abort().catch(() => {});
        await dir.removeEntry(partName).catch(() => {});
        throw err;
      }

      const partFile = await partHandle.getFile();
      const buf = await partFile.arrayBuffer();
      if (!(await verifyIntegrity(buf, asset.sha256))) {
        await dir.removeEntry(partName).catch(() => {});
        throw new Error(`アセット（${asset.file}）の SHA-256 整合性検証に失敗しました`);
      }

      if (!hasMoveMethod(partHandle)) {
        throw new Error(`OPFS ファイル移動 API が利用できません (${asset.file})`);
      }
      await partHandle.move(asset.file);
      return buf;
    } catch (err) {
      await dir.removeEntry(partName).catch(() => {});
      if (env?.signal?.aborted) {
        const abortErr = new Error("cancelled");
        abortErr.name = "AbortError";
        throw abortErr;
      }
      lastError = err;
    }
  }

  throw formatFetchError(asset.file, lastError);
}

export async function removeOpfsEntry(fileName: string): Promise<void> {
  assertSafeFileName(fileName);
  try {
    const dir = await getCacheDir();
    await dir.removeEntry(fileName);
  } catch {
    // すでに存在しない場合は無視
  }
}

export async function getOpfsBytes(
  asset: OcrAssetSpec,
  onProgress?: (ratio: number) => void,
  env?: FetchResourceEnv,
): Promise<ArrayBuffer> {
  assertSafeFileName(asset.file);
  const dir = await getCacheDir();
  const cached = await readVerifiedCache(dir, asset);
  if (cached.kind === "just") {
    return cached.value;
  }

  const existing = inFlight.get(asset.file);
  if (existing) {
    return await existing;
  }

  const promise = downloadAndVerify(dir, asset, onProgress, env).finally(() => {
    inFlight.delete(asset.file);
  });
  inFlight.set(asset.file, promise);
  return await promise;
}

export async function getOpfsText(
  asset: OcrAssetSpec,
  onProgress?: (ratio: number) => void,
  env?: FetchResourceEnv,
): Promise<string> {
  const buf = await getOpfsBytes(asset, onProgress, env);
  return new TextDecoder("utf-8").decode(buf);
}
