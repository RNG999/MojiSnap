import { settle } from "../../../../shared/api";
import { err, just, nothing, ok, type Maybe, type Result } from "../../../../shared/model";
import type { AssetUrl, OcrAssetSpec } from "../../config/assets";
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
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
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

/** Writes what the reader still has; false as soon as the asset is over the size allowed. */
async function pump(
  reader: ReadableStreamDefaultReader<Uint8Array<ArrayBuffer>>,
  writable: FileSystemWritableFileStream,
  total: number,
  loadedBefore: number,
  onProgress: (ratio: number) => void,
): Promise<boolean> {
  const { done, value } = await reader.read();
  if (done) {
    return true;
  }
  const loaded = loadedBefore + value.byteLength;
  if (loaded > MAX_ASSET_BYTES) {
    await reader.cancel().catch(() => {});
    return false;
  }
  await writable.write(value);
  if (total > 0) {
    onProgress(Math.min(1, loaded / total));
  }
  return pump(reader, writable, total, loaded, onProgress);
}

/** Writes the response to the file; false if the asset is over the size allowed. */
async function writeStream(
  response: Response,
  writable: FileSystemWritableFileStream,
  total: number,
  onProgress: (ratio: number) => void,
): Promise<boolean> {
  if (total > MAX_ASSET_BYTES) {
    return false;
  }
  if (response.body && typeof response.body.getReader === "function") {
    return pump(response.body.getReader(), writable, total, 0, onProgress);
  }
  const buf = await response.arrayBuffer();
  if (buf.byteLength > MAX_ASSET_BYTES) {
    return false;
  }
  await writable.write(buf);
  onProgress(1);
  return true;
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

type Downloaded = Result<ArrayBuffer, DownloadFailure>;

/** What a download of one asset needs, whichever source it is tried from. */
interface Download {
  readonly dir: FileSystemDirectoryHandle;
  readonly asset: OcrAssetSpec;
  readonly onProgress: (ratio: number) => void;
  readonly env: FetchResourceEnv;
}

/** Writes the response to the part file and closes it; false if it did not all get there. */
async function writePart(
  response: Response,
  partHandle: FileSystemFileHandle,
  onProgress: (ratio: number) => void,
): Promise<boolean> {
  const total = Number(response.headers.get("content-length")) || 0;
  const writable = await partHandle.createWritable();
  const written = await settle(async () => {
    const fits = await writeStream(response, writable, total, onProgress);
    await writable.close();
    return fits;
  });
  if (!written.ok) {
    await writable.abort().catch(() => {});
  }
  return written.ok && written.value;
}

/** The part file's bytes, moved into the cache under the asset's name if they are the asset's. */
async function acceptPart(
  partHandle: FileSystemFileHandle,
  asset: OcrAssetSpec,
  env: FetchResourceEnv,
): Promise<Downloaded> {
  const partFile = await partHandle.getFile();
  const buf = await partFile.arrayBuffer();
  if (!(await verifyIntegrity(buf, asset.sha256, env))) {
    return err("corrupted");
  }
  if (!hasMoveMethod(partHandle)) {
    return err("unreachable");
  }
  await partHandle.move(asset.file);
  return ok(buf);
}

/** The bytes of one source, checked and moved into the cache under the asset's name. */
async function downloadTo(
  partName: string,
  url: AssetUrl,
  { dir, asset, onProgress, env }: Download,
): Promise<Downloaded> {
  const response = await env.fetchAsset(url, env.timeoutMs);
  if (!response.ok) {
    return err("unreachable");
  }
  const partHandle = await dir.getFileHandle(partName, { create: true });
  return (await writePart(response, partHandle, onProgress))
    ? acceptPart(partHandle, asset, env)
    : err("unreachable");
}

/** One source: its bytes, or why not. Whatever it wrote is removed unless it became the asset. */
async function downloadFrom(url: AssetUrl, download: Download): Promise<Downloaded> {
  const partName = `${download.asset.file}.part`;
  const downloaded = await downloadTo(partName, url, download).catch(
    (thrown: unknown): Downloaded => err(isTimeout(thrown) ? "timedOut" : "unreachable"),
  );
  if (!downloaded.ok) {
    await download.dir.removeEntry(partName).catch(() => {});
  }
  return downloaded;
}

/** Tries the sources in order; when none gives the asset, fails with why the last one did not. */
async function downloadAndVerify(
  download: Download,
  urls: readonly AssetUrl[],
  lastFailure: DownloadFailure,
): Promise<ArrayBuffer> {
  const [url, ...later] = urls;
  if (url === undefined) {
    throw new Error(FAILURE_MESSAGES[lastFailure](download.asset.file));
  }
  const downloaded = await downloadFrom(url, download);
  return downloaded.ok ? downloaded.value : downloadAndVerify(download, later, downloaded.error);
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

  const promise = downloadAndVerify(
    { dir, asset, onProgress, env },
    asset.urls,
    "unreachable",
  ).finally(() => {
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
