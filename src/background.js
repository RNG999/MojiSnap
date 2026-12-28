const OFFSCREEN_PATH = "src/offscreen.html";
const DEFAULT_ICONS = {
  16: "/icons/icon16.png",
  32: "/icons/icon32.png",
  48: "/icons/icon48.png",
  128: "/icons/icon128.png",
};

let creatingOffscreen = null;
let ocrInProgress = false;
let currentJobId = null;
let cancelledJobId = null;
let activeOverlayTabId = null;
let iconResetTimer = null;

function createJobId() {
  return typeof crypto?.randomUUID === "function"
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function renderStatusIcon(mode, progress = 0) {
  const size = 32;
  const canvas = new OffscreenCanvas(size, size);
  const ctx = canvas.getContext("2d");

  // 元のアイコンと同じダークスレートの角丸ベース
  drawRoundedRect(ctx, 1, 1, 30, 30, 7);
  ctx.fillStyle = "#141821";
  ctx.fill();
  ctx.strokeStyle = "rgba(255, 255, 255, 0.16)";
  ctx.lineWidth = 1;
  ctx.stroke();

  if (mode === "progress") {
    const cx = 16;
    const cy = 16;
    const r = 8.5;
    // トラック
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(255, 255, 255, 0.18)";
    ctx.lineWidth = 2.6;
    ctx.stroke();

    // 進捗アーク（不確定時は落ち着いた 30% アーク、進捗ありは時計回りに塗る）
    const start = -Math.PI / 2;
    const sweep =
      progress > 0
        ? Math.max(0.15, Math.min(1, progress)) * Math.PI * 2
        : Math.PI * 0.7;
    ctx.beginPath();
    ctx.arc(cx, cy, r, start, start + sweep);
    ctx.strokeStyle = "#60a5fa";
    ctx.lineWidth = 2.6;
    ctx.lineCap = "round";
    ctx.stroke();
  } else if (mode === "ok") {
    // 落ち着いた白いチェックマーク
    ctx.beginPath();
    ctx.moveTo(9.5, 16.5);
    ctx.lineTo(14.2, 21.2);
    ctx.lineTo(22.8, 11.8);
    ctx.strokeStyle = "#f4f4f5";
    ctx.lineWidth = 2.8;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.stroke();
  } else if (mode === "error") {
    // 控えめな赤の ×
    ctx.beginPath();
    ctx.moveTo(11, 11);
    ctx.lineTo(21, 21);
    ctx.moveTo(21, 11);
    ctx.lineTo(11, 21);
    ctx.strokeStyle = "#f87171";
    ctx.lineWidth = 2.6;
    ctx.lineCap = "round";
    ctx.stroke();
  }

  return ctx.getImageData(0, 0, size, size);
}

function resetActionIcon() {
  clearTimeout(iconResetTimer);
  chrome.action.setBadgeText({ text: "" }).catch(() => {});
  chrome.action.setIcon({ path: DEFAULT_ICONS }).catch(() => {});
}

function setActionStatus(mode, progress = 0, resetAfterMs = 0) {
  clearTimeout(iconResetTimer);
  chrome.action.setBadgeText({ text: "" }).catch(() => {});
  try {
    const imageData = renderStatusIcon(mode, progress);
    chrome.action.setIcon({ imageData: { 32: imageData } }).catch(() => {});
  } catch {
    // OffscreenCanvas が使えない環境では何もしない
  }
  if (resetAfterMs > 0) {
    iconResetTimer = setTimeout(resetActionIcon, resetAfterMs);
  }
}

async function ensureOffscreenDocument() {
  const url = chrome.runtime.getURL(OFFSCREEN_PATH);
  const contexts = await chrome.runtime.getContexts({
    contextTypes: ["OFFSCREEN_DOCUMENT"],
    documentUrls: [url],
  });
  if (contexts.length > 0) return;

  if (creatingOffscreen) {
    await creatingOffscreen;
    return;
  }

  creatingOffscreen = chrome.offscreen
    .createDocument({
      url: OFFSCREEN_PATH,
      reasons: ["WORKERS", "CLIPBOARD"],
      justification:
        "Run NDLOCR-Lite ONNX Runtime Web inference and copy OCR text to clipboard.",
    })
    .catch((err) => {
      if (!String(err?.message || err).includes("single offscreen document")) {
        throw err;
      }
    });

  try {
    await creatingOffscreen;
  } finally {
    creatingOffscreen = null;
  }
}

function isInjectableUrl(url) {
  if (!url) return false;
  return /^(https?|file):/i.test(url);
}

async function triggerOcrOnTab(tab) {
  // 全タブ共通で OCR 実行中の二重起動をブロック
  if (ocrInProgress) return;
  if (!tab?.id || !isInjectableUrl(tab.url)) return;

  // 別タブに選択オーバーレイが残っていれば閉じてから開く
  if (activeOverlayTabId != null && activeOverlayTabId !== tab.id) {
    chrome.tabs
      .sendMessage(activeOverlayTabId, { type: "ocr:close" })
      .catch(() => {});
    activeOverlayTabId = null;
  }

  try {
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files: ["src/ocr.js"],
    });
    const res = await chrome.tabs.sendMessage(tab.id, { type: "ocr:toggle" });
    activeOverlayTabId = res?.open ? tab.id : null;
  } catch {
    // Chrome ウェブストア等の保護ページでは静かにスキップ
  }
}

chrome.action.onClicked.addListener((tab) => {
  triggerOcrOnTab(tab);
});

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg?.target === "background" && msg.type === "ocr:progress") {
    if (
      ocrInProgress &&
      msg.jobId === currentJobId &&
      msg.jobId !== cancelledJobId
    ) {
      setActionStatus(
        "progress",
        typeof msg.progress === "number" ? msg.progress : 0
      );
      if (msg.tabId != null) {
        chrome.tabs
          .sendMessage(msg.tabId, {
            type: "ocr:progress",
            status: msg.status,
            progress: msg.progress,
          })
          .catch(() => {});
      }
    }
    sendResponse({ ok: true });
    return false;
  }

  if (msg?.type === "ocr:warm") {
    ensureOffscreenDocument()
      .then(() =>
        chrome.runtime.sendMessage({
          target: "offscreen",
          type: "ocr:warm",
        })
      )
      .catch(() => {});
    sendResponse({ ok: true });
    return false;
  }

  if (msg?.type === "ocr:cancel") {
    if (ocrInProgress) {
      const cancelJobId = currentJobId;
      cancelledJobId = cancelJobId;
      resetActionIcon();
      chrome.runtime
        .sendMessage({
          target: "offscreen",
          type: "ocr:cancel",
          jobId: cancelJobId,
        })
        .catch(() => {});
    }
    sendResponse({ ok: true });
    return false;
  }

  if (msg?.type === "ocr:capture") {
    const tabId = sender.tab?.id;
    const windowId = sender.tab?.windowId;

    if (ocrInProgress) {
      sendResponse({ ok: false, error: "別の OCR を処理中です" });
      return false;
    }

    ocrInProgress = true;
    activeOverlayTabId = null;
    const jobId = createJobId();
    currentJobId = jobId;
    cancelledJobId = null;
    setActionStatus("progress", 0);

    (async () => {
      if (tabId == null || windowId == null) {
        return { ok: false, error: "タブ情報を取得できませんでした" };
      }

      const dataUrl = await chrome.tabs.captureVisibleTab(windowId, {
        format: "png",
      });

      // 撮影完了を即座に通知（一時非表示にしたリーダー UI の復元・必要ならトースト表示）
      chrome.tabs
        .sendMessage(tabId, { type: "ocr:captured" })
        .catch(() => {});

      await ensureOffscreenDocument();

      return await chrome.runtime.sendMessage({
        target: "offscreen",
        type: "ocr:run",
        jobId,
        dataUrl,
        rect: msg.rect,
        dpr: msg.dpr,
        dir: msg.dir,
        tabId,
      });
    })()
      .then((res) => {
        if (currentJobId === jobId) {
          ocrInProgress = false;
        }
        if (res?.cancelled) {
          resetActionIcon();
        } else {
          const hasText = Boolean(res?.ok && (res.text || "").trim());
          if (hasText && res.copied !== false) {
            setActionStatus("ok", 1, 2000);
          } else {
            setActionStatus("error", 0, 2500);
          }
        }
        sendResponse(res);
      })
      .catch((err) => {
        if (currentJobId === jobId) {
          ocrInProgress = false;
        }
        setActionStatus("error", 0, 2500);
        sendResponse({
          ok: false,
          error: err?.message || String(err),
        });
      });

    return true;
  }

  return false;
});
