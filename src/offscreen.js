const WORKER_PATH = chrome.runtime.getURL("src/ocr-worker.js");
const CORE_PATH = chrome.runtime.getURL(
  "vendor/tesseract/tesseract-core-simd-lstm.wasm.js"
);

const STATUS_LABELS = {
  "loading tesseract core": "OCRエンジン読込中...",
  "initializing tesseract": "OCR初期化中...",
  "loading language traineddata": "言語データ取得中...",
  "initializing api": "認識準備中...",
  "recognizing text": "OCR認識中...",
};

let activeWorker = null;
let activeLang = null;
let currentTabId = null;
let lastProgressSentAt = 0;
let jobQueue = Promise.resolve();

function reportProgress(status, progress) {
  if (currentTabId == null) return;
  const now = Date.now();
  if (progress > 0 && progress < 1 && now - lastProgressSentAt < 120) return;
  lastProgressSentAt = now;

  chrome.runtime
    .sendMessage({
      target: "background",
      type: "ocr:progress",
      tabId: currentTabId,
      status: STATUS_LABELS[status] || "OCR処理中...",
      progress,
    })
    .catch(() => {});
}

async function getWorker(lang) {
  if (activeWorker && activeLang === lang) {
    return activeWorker;
  }

  if (activeWorker) {
    try {
      await activeWorker.terminate();
    } catch {
      // ignore
    }
    activeWorker = null;
    activeLang = null;
  }

  const worker = await Tesseract.createWorker(lang, 1, {
    workerPath: WORKER_PATH,
    corePath: CORE_PATH,
    workerBlobURL: false,
    logger: (m) => {
      if (m && typeof m.status === "string") {
        reportProgress(m.status, typeof m.progress === "number" ? m.progress : 0);
      }
    },
  });

  // 縦書き (jpn_vert) は縦書きブロック用 PSM(5)、横書きは単一ブロック PSM(6) でレイアウト解析を短縮
  const psm = lang === "jpn_vert" ? "5" : "6";
  await worker.setParameters({
    tessedit_pageseg_mode: psm,
    preserve_interword_spaces: "0",
  });

  activeWorker = worker;
  activeLang = lang;
  return worker;
}

function loadImage(dataUrl) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("スクリーンショットの読み込みに失敗しました"));
    img.src = dataUrl;
  });
}

function preprocessCanvas(canvas, padding, contentW, contentH, pixelScale) {
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  const cw = canvas.width;
  const ch = canvas.height;
  const imageData = ctx.getImageData(0, 0, cw, ch);
  const data = imageData.data;

  // 1. グレースケール化 & 輝度ヒストグラム集計（余白を除くコンテンツ領域のみ）
  const lum = new Uint8Array(cw * ch);
  const hist = new Uint32Array(256);
  const x0 = padding;
  const y0 = padding;
  const x1 = padding + contentW;
  const y1 = padding + contentH;

  for (let y = 0; y < ch; y++) {
    for (let x = 0; x < cw; x++) {
      const idx = y * cw + x;
      const p = idx * 4;
      const v = Math.round(
        0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2]
      );
      lum[idx] = v;
      if (x >= x0 && x < x1 && y >= y0 && y < y1) {
        hist[v]++;
      }
    }
  }

  // 2. ダークモード判定（背景が暗ければ白黒反転）＆コントラスト正規化
  const totalPixels = contentW * contentH;
  const percentile = (ratio) => {
    const target = totalPixels * ratio;
    let acc = 0;
    for (let i = 0; i < 256; i++) {
      acc += hist[i];
      if (acc >= target) return i;
    }
    return 255;
  };

  const median = percentile(0.5);
  const isDarkBg = median < 128;

  if (isDarkBg) {
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        lum[y * cw + x] = 255 - lum[y * cw + x];
      }
    }
  }

  const fg = isDarkBg ? 255 - percentile(0.995) : percentile(0.005);
  const bg = isDarkBg ? 255 - percentile(0.15) : percentile(0.85);
  const needStretch = bg < 245 || fg > 30;
  if (needStretch && bg - fg > 20) {
    const range = bg - fg;
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        const idx = y * cw + x;
        const norm = Math.round(((lum[idx] - fg) * 255) / range);
        lum[idx] = norm < 0 ? 0 : norm > 255 ? 255 : norm;
      }
    }
  }

  // 3. 罫線（長い水平・垂直の細い直線）を検出して除去
  const dark = new Uint8Array(cw * ch);
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const idx = y * cw + x;
      if (lum[idx] < 195) dark[idx] = 1;
    }
  }

  const eraseMask = new Uint8Array(cw * ch);
  const maxThick = Math.max(4, Math.min(10, Math.round(3.5 * pixelScale)));
  const minH = Math.max(60, Math.round(contentW * 0.25));
  const minV = Math.max(60, Math.round(contentH * 0.25));

  // 水平罫線の検出（角の交差部も残らないよう端の1〜2pxも含めて除去）
  for (let y = y0; y < y1; y++) {
    let x = x0;
    while (x < x1) {
      if (!dark[y * cw + x]) {
        x++;
        continue;
      }
      const start = x;
      while (x < x1 && dark[y * cw + x]) x++;
      const runLen = x - start;
      if (runLen < minH) continue;

      let thinCount = 0;
      for (let rx = start; rx < x; rx++) {
        let top = y;
        while (top > y0 && dark[(top - 1) * cw + rx] && y - top <= maxThick) top--;
        let bot = y;
        while (bot < y1 - 1 && dark[(bot + 1) * cw + rx] && bot - y <= maxThick) bot++;
        if (bot - top + 1 <= maxThick) thinCount++;
      }

      if (thinCount / runLen >= 0.6) {
        for (let rx = start; rx < x; rx++) {
          let top = y;
          while (top > y0 && dark[(top - 1) * cw + rx] && y - top <= maxThick) top--;
          let bot = y;
          while (bot < y1 - 1 && dark[(bot + 1) * cw + rx] && bot - y <= maxThick) bot++;
          if (bot - top + 1 <= maxThick) {
            for (let ry = top; ry <= bot; ry++) {
              eraseMask[ry * cw + rx] = 1;
            }
          }
        }
      }
    }
  }

  // 垂直罫線の検出
  for (let x = x0; x < x1; x++) {
    let y = y0;
    while (y < y1) {
      if (!dark[y * cw + x]) {
        y++;
        continue;
      }
      const start = y;
      while (y < y1 && dark[y * cw + x]) y++;
      const runLen = y - start;
      if (runLen < minV) continue;

      let thinCount = 0;
      for (let ry = start; ry < y; ry++) {
        let left = x;
        while (left > x0 && dark[ry * cw + (left - 1)] && x - left <= maxThick) left--;
        let right = x;
        while (right < x1 - 1 && dark[ry * cw + (right + 1)] && right - x <= maxThick) right++;
        if (right - left + 1 <= maxThick) thinCount++;
      }

      if (thinCount / runLen >= 0.6) {
        for (let ry = start; ry < y; ry++) {
          let left = x;
          while (left > x0 && dark[ry * cw + (left - 1)] && x - left <= maxThick) left--;
          let right = x;
          while (right < x1 - 1 && dark[ry * cw + (right + 1)] && right - x <= maxThick) right++;
          if (right - left + 1 <= maxThick) {
            for (let rx = left; rx <= right; rx++) {
              eraseMask[ry * cw + rx] = 1;
            }
          }
        }
      }
    }
  }

  // 結果を書き戻す
  for (let i = 0; i < cw * ch; i++) {
    const v = eraseMask[i] ? 255 : lum[i];
    const p = i * 4;
    data[p] = v;
    data[p + 1] = v;
    data[p + 2] = v;
    data[p + 3] = 255;
  }

  ctx.putImageData(imageData, 0, 0);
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

  // 三点リーダや濁点など小さな記号を潰さないよう標準解像度は1.5倍、極小領域は2倍、大きすぎる画像は縮小
  const maxDim = Math.max(sw, sh);
  let resize = 1;
  if (scale < 2) {
    if (sh < 60 || sw < 120) {
      resize = 2;
    } else if (maxDim <= 1000) {
      resize = 1.5;
    }
  }
  if (maxDim * resize > 1800) {
    resize = 1800 / maxDim;
  }
  const padding = 12;

  const dw = Math.max(1, Math.round(sw * resize));
  const dh = Math.max(1, Math.round(sh * resize));

  const canvas = document.createElement("canvas");
  canvas.width = dw + padding * 2;
  canvas.height = dh + padding * 2;

  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, sx, sy, sw, sh, padding, padding, dw, dh);

  preprocessCanvas(canvas, padding, dw, dh, scale * resize);

  return canvas;
}

function normalizeLeaders(seq) {
  let dots = 0;
  for (const ch of seq) {
    if (ch === "…") dots += 3;
    else if (ch === "‥") dots += 2;
    else dots += 1;
  }
  return "…".repeat(Math.max(1, Math.round(dots / 3)));
}

function cleanOcrText(raw, lang) {
  let text = String(raw || "").replace(/\r\n/g, "\n");
  if (lang.includes("jpn")) {
    const jpChar =
      "[\\p{Script=Han}\\p{Script=Hiragana}\\p{Script=Katakana}ー―〜～、。・「」『』（）【】《》〈〉［］！？…‥※①-⑳]";

    // 「::…:」「:…:」「…...」など、三点/二点リーダに : . ・ が混ざった誤認識を正規化
    text = text.replace(/[:.・‥…]{2,}/g, (match) => {
      if (/[…‥]/.test(match) && /[:.・]/.test(match)) {
        return normalizeLeaders(match);
      }
      return match;
    });

    // 連続する中黒（・・・ / ・・・・・・）を三点リーダに正規化
    text = text.replace(/・{3,}/g, (match) => normalizeLeaders(match));

    // 日本語に隣接する「...」「:::」「:.・」などの3文字以上の連続ドットを正規化
    const afterJp = new RegExp(`(${jpChar})([:.・]{3,})`, "gu");
    const beforeJp = new RegExp(`([:.・]{3,})(?=${jpChar})`, "gu");
    text = text.replace(afterJp, (_, prev, seq) => prev + normalizeLeaders(seq));
    text = text.replace(beforeJp, (seq) => normalizeLeaders(seq));

    // 日本語文字間・記号間の不要スペースを除去（英単語間のスペースと改行は維持）
    // 丸数字①-⑳の直前のスペースは区切りとして維持し、直後のスペースのみ詰める
    const jpNoCircled =
      "[\\p{Script=Han}\\p{Script=Hiragana}\\p{Script=Katakana}ー―〜～、。・「」『』（）【】《》〈〉［］！？…‥※]";
    text = text.replace(
      new RegExp(`(${jpChar})[ \\t]+(?=${jpNoCircled})`, "gu"),
      "$1"
    );

    // 二倍ダッシュ「――」が「ー一」に化ける誤認識を補正（スペース除去後に適用）
    text = text.replace(
      new RegExp(`(${jpNoCircled})ー一(?=${jpNoCircled})`, "gu"),
      "$1――"
    );

    // 「〈補足〉」の開き括弧が半角「<」に化ける誤認識を補正
    text = text.replace(/<\s*([^<>\n]+?)\s*〉/g, "〈$1〉");

    // 温度の「℃」が「"C」に化ける誤認識を補正
    text = text.replace(/(\d)"C\b/g, "$1℃");

    // 日本語と半角記号（!?():,）や数字の間の不要スペースを整理
    text = text.replace(
      new RegExp(`(${jpChar})[ \\t]+([!?！？、。])`, "gu"),
      "$1$2"
    );
    text = text.replace(/([!?])[ \t]+([!?])/g, "$1$2");
    text = text.replace(/([（(\[【《〈「『])[ \t]+/g, "$1");
    text = text.replace(/[ \t]+([）)\]】》〉」』])/g, "$1");
    text = text.replace(
      new RegExp(`(${jpChar})[ \\t]+([0-9]+(?:[.,][0-9]+)?%?)`, "gu"),
      "$1$2"
    );
    text = text.replace(
      new RegExp(`([0-9]+(?:[.,][0-9]+)?%?)[ \\t]+(${jpChar})`, "gu"),
      "$1$2"
    );
    // 日本語文中の「見出し : 内容」のような前後にスペースがあるコロンを整理
    text = text.replace(
      new RegExp(`(${jpChar})[ \\t]*:[ \\t]*(?=${jpChar})`, "gu"),
      "$1："
    );
  }
  return text
    .split("\n")
    .map((line) => {
      let s = line.trimEnd();
      if (lang.includes("jpn")) {
        // 枠線（縦罫線）の消し残りが行頭・行末に孤立した「|」「｜」として出た場合を除去
        s = s.replace(/^[|｜][ \t]+/, "").replace(/[ \t]+[|｜]$/, "");
      }
      return s;
    })
    .filter((line) => !/^[─━│┃┌┐└┘├┤┬┴┼═║╔╗╚╝╠╣╦╩╬_＿|｜]+$/.test(line.trim()))
    .join("\n")
    .trim();
}

async function runOcrJob({ dataUrl, rect, dpr, lang, tabId }) {
  currentTabId = tabId;
  lastProgressSentAt = 0;
  try {
    const canvas = await cropImage(dataUrl, rect, dpr);
    const worker = await getWorker(lang || "jpn");
    const { data } = await worker.recognize(canvas);
    const text = cleanOcrText(data?.text, lang || "jpn");
    return { ok: true, text };
  } catch (err) {
    return { ok: false, error: err?.message || String(err) };
  } finally {
    currentTabId = null;
  }
}

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg?.target !== "offscreen") {
    return false;
  }

  if (msg.type === "ocr:warm") {
    jobQueue = jobQueue
      .then(() => getWorker(msg.lang || "jpn"))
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
