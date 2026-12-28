const CACHE_DIR_NAME = "mojisnap-ndlocr-v2";
const DEFAULT_FETCH_TIMEOUT_MS = 30_000;
const inFlight = new Map<string, Promise<ArrayBuffer>>();

export interface FetchResourceEnv {
  readonly timeoutMs?: number;
  readonly signal?: AbortSignal;
}

type MovableFileHandle = FileSystemFileHandle & {
  move: (newName: string) => Promise<void>;
};

async function getCacheDir(): Promise<FileSystemDirectoryHandle> {
  const root = await navigator.storage.getDirectory();
  return await root.getDirectoryHandle(CACHE_DIR_NAME, { create: true });
}

async function readExisting(
  dir: FileSystemDirectoryHandle,
  fileName: string,
): Promise<ArrayBuffer | null> {
  try {
    const handle = await dir.getFileHandle(fileName);
    const file = await handle.getFile();
    if (file.size > 0) {
      return await file.arrayBuffer();
    }
  } catch {
    // 未キャッシュ
  }
  return null;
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
  if (res.body && typeof res.body.getReader === "function") {
    const reader = res.body.getReader();
    let loaded = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) {
        break;
      }
      await writable.write(value);
      loaded += value.byteLength;
      if (onProgress && total > 0) {
        onProgress(Math.min(1, loaded / total));
      }
    }
    return;
  }
  const buf = await res.arrayBuffer();
  await writable.write(buf);
  if (onProgress) {
    onProgress(1);
  }
}

function formatFetchError(fileName: string, err: unknown): Error {
  if (err instanceof DOMException && err.name === "TimeoutError") {
    return new Error(
      `モデル・設定（${fileName}）の取得がタイムアウトしました。ネットワーク接続を確認してください`,
    );
  }
  return new Error(
    `モデル・設定（${fileName}）の取得に失敗しました。ネットワーク接続を確認してください`,
  );
}

async function downloadToOpfs(
  dir: FileSystemDirectoryHandle,
  fileName: string,
  urls: readonly string[],
  onProgress?: (ratio: number) => void,
  env?: FetchResourceEnv,
): Promise<ArrayBuffer> {
  let lastError: unknown = null;

  for (const url of urls) {
    if (env?.signal?.aborted) {
      const abortErr = new Error("cancelled");
      abortErr.name = "AbortError";
      throw abortErr;
    }
    const partName = `${fileName}.part`;
    try {
      const res = await fetch(url, {
        mode: "cors",
        credentials: "omit",
        signal: buildFetchSignal(env),
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status} (${url})`);
      }

      const total = Number(res.headers.get("content-length")) || 0;
      const partHandle = (await dir.getFileHandle(partName, {
        create: true,
      })) as MovableFileHandle;
      const writable = await partHandle.createWritable();

      try {
        await writeStream(res, writable, total, onProgress);
        await writable.close();
      } catch (err) {
        await writable.abort().catch(() => {});
        await dir.removeEntry(partName).catch(() => {});
        throw err;
      }

      await partHandle.move(fileName);
      const finalHandle = await dir.getFileHandle(fileName);
      const finalFile = await finalHandle.getFile();
      return await finalFile.arrayBuffer();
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

  throw formatFetchError(fileName, lastError);
}

export async function removeOpfsEntry(fileName: string): Promise<void> {
  try {
    const dir = await getCacheDir();
    await dir.removeEntry(fileName);
  } catch {
    // すでに存在しない場合は無視
  }
}

export async function getOpfsBytes(
  fileName: string,
  urls: readonly string[],
  onProgress?: (ratio: number) => void,
  env?: FetchResourceEnv,
): Promise<ArrayBuffer> {
  const dir = await getCacheDir();
  const cached = await readExisting(dir, fileName);
  if (cached) {
    return cached;
  }

  const existing = inFlight.get(fileName);
  if (existing) {
    return await existing;
  }

  const promise = downloadToOpfs(dir, fileName, urls, onProgress, env).finally(() => {
    inFlight.delete(fileName);
  });
  inFlight.set(fileName, promise);
  return await promise;
}

export async function getOpfsText(
  fileName: string,
  urls: readonly string[],
  onProgress?: (ratio: number) => void,
  env?: FetchResourceEnv,
): Promise<string> {
  const buf = await getOpfsBytes(fileName, urls, onProgress, env);
  return new TextDecoder("utf-8").decode(buf);
}
