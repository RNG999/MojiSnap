// OPFS (Origin Private File System) を使ったモデルキャッシュ。
// ストリーミング書き込み + .part からのアトミックリネームで破損を防ぎ、
// 2回目以降はローカルファイルとして高速に読み込む。
(() => {
  const CACHE_DIR_NAME = "mojisnap-ndlocr-v2";
  const inFlight = new Map();

  async function getCacheDir() {
    const root = await navigator.storage.getDirectory();
    return await root.getDirectoryHandle(CACHE_DIR_NAME, { create: true });
  }

  async function readExisting(dir, fileName) {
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

  async function downloadToOpfs(dir, fileName, urls, onProgress) {
    let lastError = null;

    for (const url of urls) {
      const partName = `${fileName}.part`;
      try {
        const res = await fetch(url, { mode: "cors", credentials: "omit" });
        if (!res.ok) {
          throw new Error(`HTTP ${res.status} (${url})`);
        }

        const total = Number(res.headers.get("content-length")) || 0;
        const partHandle = await dir.getFileHandle(partName, { create: true });
        const writable = await partHandle.createWritable();

        try {
          if (res.body && typeof res.body.getReader === "function") {
            const reader = res.body.getReader();
            let loaded = 0;
            while (true) {
              const { done, value } = await reader.read();
              if (done) break;
              await writable.write(value);
              loaded += value.byteLength;
              if (onProgress && total > 0) {
                onProgress(Math.min(1, loaded / total));
              }
            }
          } else {
            const buf = await res.arrayBuffer();
            await writable.write(buf);
            if (onProgress) onProgress(1);
          }
          await writable.close();
        } catch (err) {
          await writable.abort().catch(() => {});
          await dir.removeEntry(partName).catch(() => {});
          throw err;
        }

        // Chrome 111+ の move() でアトミックに確定させる
        await partHandle.move(fileName);
        const finalHandle = await dir.getFileHandle(fileName);
        const finalFile = await finalHandle.getFile();
        return await finalFile.arrayBuffer();
      } catch (err) {
        lastError = err;
        await dir.removeEntry(partName).catch(() => {});
      }
    }

    throw lastError || new Error(`モデルの取得に失敗しました: ${fileName}`);
  }

  async function getBytes(fileName, urls, onProgress) {
    const dir = await getCacheDir();
    const cached = await readExisting(dir, fileName);
    if (cached) {
      return cached;
    }

    if (inFlight.has(fileName)) {
      return await inFlight.get(fileName);
    }

    const promise = downloadToOpfs(dir, fileName, urls, onProgress).finally(
      () => {
        inFlight.delete(fileName);
      }
    );
    inFlight.set(fileName, promise);
    return await promise;
  }

  async function getText(fileName, urls, onProgress) {
    const buf = await getBytes(fileName, urls, onProgress);
    return new TextDecoder("utf-8").decode(buf);
  }

  self.MojiSnapOpfs = { getBytes, getText };
})();
