let currentTabId = null;
let currentJobId = null;
const cancelledJobIds = new Set();
let lastProgressSentAt = 0;
let lastProgressStatus = "";
let jobQueue = Promise.resolve();

function reportProgress(status, progress) {
  if (currentTabId == null) return;
  if (currentJobId != null && cancelledJobIds.has(currentJobId)) return;
  const nextStatus = status || "OCR処理中...";
  const now = Date.now();
  // 同じステータスの途中進捗だけ間引く（フェーズ切り替わりは必ず即時通知）
  if (
    nextStatus === lastProgressStatus &&
    progress > 0 &&
    progress < 1 &&
    now - lastProgressSentAt < 100
  ) {
    return;
  }
  lastProgressSentAt = now;
  lastProgressStatus = nextStatus;

  chrome.runtime
    .sendMessage({
      target: "background",
      type: "ocr:progress",
      jobId: currentJobId,
      tabId: currentTabId,
      status: nextStatus,
      progress: typeof progress === "number" ? progress : 0,
    })
    .catch(() => {});
}

function loadImage(dataUrl) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () =>
      reject(new Error("スクリーンショットの読み込みに失敗しました"));
    img.src = dataUrl;
  });
}

async function cropImage(dataUrl, rect, dpr) {
  const img = await loadImage(dataUrl);
  const scale = Number.isFinite(dpr) && dpr > 0 ? dpr : 1;

  const sx = Math.max(0, Math.round(rect.x * scale));
  const sy = Math.max(0, Math.round(rect.y * scale));
  const sw = Math.min(img.naturalWidth - sx, Math.round(rect.width * scale));
  const sh = Math.min(img.naturalHeight - sy, Math.round(rect.height * scale));

  if (sw <= 0 || sh <= 0) {
    throw new Error("選択範囲が画像領域外です");
  }

  const canvas = document.createElement("canvas");
  canvas.width = sw;
  canvas.height = sh;
  const ctx = canvas.getContext("2d");
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
  return canvas;
}

function copyInOffscreen(text) {
  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.setAttribute("readonly", "");
  textarea.style.cssText = "position: fixed; left: -9999px; top: 0;";
  document.body.append(textarea);
  textarea.select();
  try {
    return document.execCommand("copy");
  } catch {
    return false;
  } finally {
    textarea.remove();
  }
}

async function runOcrJob({ jobId, dataUrl, rect, dpr, dir, tabId }) {
  currentTabId = tabId;
  currentJobId = jobId;
  lastProgressSentAt = 0;
  lastProgressStatus = "";
  const isCancelled = () => jobId != null && cancelledJobIds.has(jobId);
  try {
    if (isCancelled()) return { ok: false, cancelled: true };
    const canvas = await cropImage(dataUrl, rect, dpr);
    if (isCancelled()) return { ok: false, cancelled: true };
    const text = await MojiSnapNdlOcr.recognize(
      canvas,
      dir || "auto",
      reportProgress,
      isCancelled
    );
    if (isCancelled()) return { ok: false, cancelled: true };
    const trimmed = (text || "").trim();
    const copied = trimmed ? copyInOffscreen(trimmed) : false;
    return { ok: true, text: trimmed, copied };
  } catch (err) {
    if (err?.name === "AbortError" || isCancelled()) {
      return { ok: false, cancelled: true };
    }
    return { ok: false, error: err?.message || String(err) };
  } finally {
    if (jobId != null) cancelledJobIds.delete(jobId);
    currentTabId = null;
    currentJobId = null;
  }
}

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg?.target !== "offscreen") {
    return false;
  }

  if (msg.type === "ocr:cancel") {
    if (msg.jobId != null) {
      cancelledJobIds.add(msg.jobId);
    }
    sendResponse({ ok: true });
    return false;
  }

  if (msg.type === "ocr:warm") {
    jobQueue = jobQueue
      .then(() => MojiSnapNdlOcr.warm())
      .catch(() => {});
    sendResponse({ ok: true });
    return false;
  }

  if (msg.type !== "ocr:run") {
    return false;
  }

  jobQueue = jobQueue
    .then(() => runOcrJob(msg))
    .catch((err) => ({ ok: false, error: err?.message || String(err) }));

  jobQueue.then(sendResponse);
  return true;
});
