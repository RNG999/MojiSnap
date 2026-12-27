const OFFSCREEN_PATH = "src/offscreen.html";
let creatingOffscreen = null;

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
      reasons: ["WORKERS"],
      justification:
        "Run Tesseract.js Web Worker for OCR on captured screen regions.",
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
  if (!tab?.id || !isInjectableUrl(tab.url)) return;
  try {
    // src/ocr.js は二重初期化ガード済みなので、先に注入を保証してから送ることで
    // 「Receiving end does not exist」エラーの発生を防ぐ
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files: ["src/ocr.js"],
    });
    await chrome.tabs.sendMessage(tab.id, { type: "ocr:toggle" });
  } catch {
    // Chrome ウェブストア等の保護ページでは静かにスキップ
  }
}

chrome.action.onClicked.addListener((tab) => {
  triggerOcrOnTab(tab);
});

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg?.target === "background" && msg.type === "ocr:progress") {
    if (msg.tabId != null) {
      chrome.tabs
        .sendMessage(msg.tabId, {
          type: "ocr:progress",
          status: msg.status,
          progress: msg.progress,
        })
        .catch(() => {});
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
          lang: msg.lang,
        })
      )
      .catch(() => {});
    sendResponse({ ok: true });
    return false;
  }

  if (msg?.type === "ocr:capture") {
    const tabId = sender.tab?.id;
    const windowId = sender.tab?.windowId;

    (async () => {
      if (tabId == null || windowId == null) {
        return { ok: false, error: "タブ情報を取得できませんでした" };
      }

      const dataUrl = await chrome.tabs.captureVisibleTab(windowId, {
        format: "png",
      });

      // 撮影完了を即座に通知（一時非表示にしたリーダー UI をすぐ復元させる）
      chrome.tabs
        .sendMessage(tabId, { type: "ocr:captured" })
        .catch(() => {});

      chrome.tabs
        .sendMessage(tabId, {
          type: "ocr:progress",
          status: "OCRを準備中...",
          progress: 0,
        })
        .catch(() => {});

      await ensureOffscreenDocument();

      return await chrome.runtime.sendMessage({
        target: "offscreen",
        type: "ocr:run",
        dataUrl,
        rect: msg.rect,
        dpr: msg.dpr,
        lang: msg.lang,
        tabId,
      });
    })()
      .then(sendResponse)
      .catch((err) => {
        sendResponse({
          ok: false,
          error: err?.message || String(err),
        });
      });

    return true;
  }

  return false;
});
