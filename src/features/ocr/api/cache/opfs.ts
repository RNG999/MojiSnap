import { just, nothing, type Maybe } from "../../../../shared/model";
import { ALLOWED_ASSET_HOSTS, type OcrAssetSpec } from "../../config/assets";

const CACHE_DIR_NAME = "mojisnap-ndlocr-v2";
export const DEFAULT_FETCH_TIMEOUT_MS = 30_000;
const MAX_ASSET_BYTES = 80 * 1024 * 1024;
const SAFE_FILENAME_RE = /^[A-Za-z0-9._-]+$/u;

const inFlight = new Map<string, Promise<ArrayBuffer>>();

export interface FetchResourceEnv {
  readonly timeoutMs: number;
  readonly crypto: {
    readonly subtle: {
      readonly digest: (algorithm: "SHA-256", data: ArrayBuffer) => Promise<ArrayBuffer>;
    };
  };
  readonly navigator: {
    readonly storage: { readonly getDirectory: () => Promise<FileSystemDirectoryHandle> };
  };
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
    const handle = await dir.getFileHandle(asset.file);
    const file = await handle.getFile();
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
  onProgress: (ratio: number) => void,
  env: FetchResourceEnv,
): Promise<ArrayBuffer> {
  let lastError: unknown;

  for (const url of asset.urls) {
    const partName = `${asset.file}.part`;
    try {
      assertAllowedUrl(url);
      const response = await fetch(url, {
        mode: "cors",
        credentials: "omit",
        signal: AbortSignal.timeout(env.timeoutMs),
      });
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
        throw new Error(`アセット（${asset.file}）の SHA-256 整合性検証に失敗しました`);
      }

      if (!hasMoveMethod(partHandle)) {
        throw new Error(`OPFS ファイル移動 API が利用できません (${asset.file})`);
      }
      await partHandle.move(asset.file);
      return buf;
    } catch (err) {
      await dir.removeEntry(partName).catch(() => {});
      lastError = err;
    }
  }

  throw formatFetchError(asset.file, lastError);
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

export async function loadOpfsText(
  asset: OcrAssetSpec,
  onProgress: (ratio: number) => void,
  env: FetchResourceEnv,
): Promise<string> {
  const buf = await loadOpfsBytes(asset, onProgress, env);
  return new TextDecoder("utf-8").decode(buf);
}
