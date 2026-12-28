// 範囲選択オーバーレイを表示し、選択領域を background -> offscreen で OCR してコピーする。
(() => {
  if (window.__mojisnapInitialized) return;
  window.__mojisnapInitialized = true;

  const STORAGE_KEY = "mojisnap_settings";

  const DIR_MODES = [
    { id: "auto", label: "自動" },
    { id: "h", label: "横書き" },
    { id: "v", label: "縦書き" },
  ];

  let settings = { dir: "auto" };
  let overlayHost = null;
  let running = false;

  const formatSummary = (s = settings) => {
    const dirLabel =
      DIR_MODES.find((m) => m.id === s.dir)?.label || "自動";
    return `方向 · ${dirLabel}`;
  };

  const loadSettings = async () => {
    try {
      const res = await chrome.storage.local.get(STORAGE_KEY);
      const saved = res[STORAGE_KEY];
      if (saved && DIR_MODES.some((m) => m.id === saved.dir)) {
        settings = { dir: saved.dir };
      }
    } catch {
      // storage が利用できない場合はデフォルトを使う
    }
  };

  const saveSettings = (next) => {
    settings = { dir: next.dir };
    try {
      chrome.storage.local.set({ [STORAGE_KEY]: settings });
    } catch {
      // ignore
    }
  };

  const legacyCopy = (text) => {
    let copied = false;
    const onCopy = (e) => {
      e.preventDefault();
      e.stopImmediatePropagation();
      e.clipboardData.setData("text/plain", text);
      copied = true;
    };
    window.addEventListener("copy", onCopy, true);
    try {
      return document.execCommand("copy") && copied;
    } finally {
      window.removeEventListener("copy", onCopy, true);
    }
  };

  const copyText = async (text) => {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      return legacyCopy(text);
    }
  };

  // Shadow DOM でページCSSの影響を受けない控えめな HUD トースト
  let toastHost = null;
  let toastRefs = null;
  let toastTimer = null;
  let toastHideTimer = null;
  let toastTone = null;
  const RING_CIRCUMFERENCE = 2 * Math.PI * 5.5;

  const ensureToast = () => {
    if (toastHost && toastRefs) return toastRefs;
    const host = document.createElement("div");
    host.id = "mojisnap-toast-host";
    host.style.cssText =
      "position: fixed; right: 20px; bottom: 20px; z-index: 2147483647; pointer-events: none;";
    const shadow = host.attachShadow({ mode: "closed" });
    shadow.innerHTML = `
      <style>
        @keyframes ringSpin {
          from { transform: rotate(-90deg); }
          to { transform: rotate(270deg); }
        }
        @keyframes checkDraw {
          from { stroke-dashoffset: 14; }
          to { stroke-dashoffset: 0; }
        }
        .toast {
          display: flex;
          align-items: center;
          gap: 8px;
          width: 224px;
          padding: 7px 12px;
          border-radius: 8px;
          background: rgba(24, 24, 27, 0.92);
          border: 1px solid rgba(255, 255, 255, 0.09);
          color: #f4f4f5;
          font: 500 12.5px/1.3 -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
          -webkit-font-smoothing: antialiased;
          box-shadow: 0 4px 16px rgba(0, 0, 0, 0.28);
          opacity: 1;
          transform: translateY(0);
          transition: opacity 0.16s ease, transform 0.16s ease;
        }
        .toast.leaving {
          opacity: 0;
          transform: translateY(3px);
        }
        .icon {
          width: 14px;
          height: 14px;
          flex: 0 0 14px;
          display: flex;
          align-items: center;
          justify-content: center;
        }
        .ring {
          transform: rotate(-90deg);
        }
        .ring.indeterminate {
          animation: ringSpin 1.2s linear infinite;
        }
        .ring-track {
          stroke: rgba(255, 255, 255, 0.18);
        }
        .ring-fill {
          stroke: #e4e4e7;
          transition: stroke-dashoffset 0.14s ease-out;
        }
        .check-path {
          stroke: #e4e4e7;
          stroke-dasharray: 14;
          stroke-dashoffset: 0;
          animation: checkDraw 0.18s ease-out;
        }
        .err-path {
          stroke: #f87171;
        }
        .cancel-path {
          stroke: #a1a1aa;
        }
        .msg {
          flex: 1;
          min-width: 0;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .meta {
          color: #a1a1aa;
          font-size: 11.5px;
          font-variant-numeric: tabular-nums;
          text-align: right;
          white-space: nowrap;
          flex-shrink: 0;
        }
        .meta:empty {
          display: none;
        }
        .cancel {
          display: none;
          align-items: center;
          justify-content: center;
          width: 18px;
          height: 18px;
          margin-right: -3px;
          border: none;
          border-radius: 4px;
          background: transparent;
          color: #a1a1aa;
          cursor: pointer;
          pointer-events: auto;
          flex-shrink: 0;
          transition: background 0.12s ease, color 0.12s ease;
        }
        .cancel:hover {
          background: rgba(255, 255, 255, 0.12);
          color: #f4f4f5;
        }
        .toast.cancellable .cancel {
          display: inline-flex;
        }
      </style>
      <div class="toast">
        <span class="icon"></span>
        <span class="msg"></span>
        <span class="meta"></span>
        <button type="button" class="cancel" title="キャンセル (Esc)" aria-label="キャンセル">
          <svg width="10" height="10" viewBox="0 0 12 12" fill="none">
            <path d="M2.5 2.5l7 7M9.5 2.5l-7 7" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>
          </svg>
        </button>
      </div>
    `;
    toastHost = host;
    const cancelBtn = shadow.querySelector(".cancel");
    cancelBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      cancelRunningOcr();
    });
    toastRefs = {
      box: shadow.querySelector(".toast"),
      icon: shadow.querySelector(".icon"),
      msg: shadow.querySelector(".msg"),
      meta: shadow.querySelector(".meta"),
      ringSvg: null,
      ringFill: null,
    };
    return toastRefs;
  };

  const setToastIcon = (refs, tone) => {
    if (toastTone === tone) return;
    toastTone = tone;
    refs.ringSvg = null;
    refs.ringFill = null;

    if (tone === "ok") {
      refs.icon.innerHTML = `<svg width="14" height="14" viewBox="0 0 14 14" fill="none"><path class="check-path" d="M2.8 7.3l2.7 2.7 5.7-5.8" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    } else if (tone === "cancel") {
      refs.icon.innerHTML = `<svg width="14" height="14" viewBox="0 0 14 14" fill="none"><rect class="cancel-path" x="3.75" y="3.75" width="6.5" height="6.5" rx="1.6" stroke-width="1.5"/></svg>`;
    } else if (tone === "error") {
      refs.icon.innerHTML = `<svg width="14" height="14" viewBox="0 0 14 14" fill="none"><path class="err-path" d="M3.8 3.8l6.4 6.4M10.2 3.8l-6.4 6.4" stroke-width="1.5" stroke-linecap="round"/></svg>`;
    } else {
      refs.icon.innerHTML = `<svg class="ring indeterminate" width="14" height="14" viewBox="0 0 14 14" fill="none"><circle class="ring-track" cx="7" cy="7" r="5.5" stroke-width="1.6"/><circle class="ring-fill" cx="7" cy="7" r="5.5" stroke-width="1.6" stroke-linecap="round" stroke-dasharray="${RING_CIRCUMFERENCE.toFixed(2)}" stroke-dashoffset="${(RING_CIRCUMFERENCE * 0.72).toFixed(2)}"/></svg>`;
      refs.ringSvg = refs.icon.querySelector(".ring");
      refs.ringFill = refs.icon.querySelector(".ring-fill");
    }
  };

  const showToast = (
    message,
    tone = "info",
    durationMs = 2200,
    progress = null,
    metaText = ""
  ) => {
    const refs = ensureToast();
    clearTimeout(toastTimer);
    clearTimeout(toastHideTimer);
    refs.box.classList.remove("leaving");

    // 同じ tone のときはアイコン DOM を作り直さず、リングの進捗だけ更新する（ちらつき防止）
    setToastIcon(refs, tone);
    refs.box.classList.toggle("cancellable", tone === "info" && running);
    refs.msg.textContent = message;

    if (tone === "info" && typeof progress === "number") {
      const clamped = Math.max(0, Math.min(1, progress));
      const pct = Math.round(clamped * 100);
      refs.meta.textContent = pct > 0 ? `${pct}%` : metaText;
      if (refs.ringSvg && refs.ringFill) {
        if (clamped > 0) {
          refs.ringSvg.classList.remove("indeterminate");
          refs.ringFill.style.strokeDashoffset = (
            RING_CIRCUMFERENCE *
            (1 - clamped)
          ).toFixed(2);
        } else {
          refs.ringSvg.classList.add("indeterminate");
          refs.ringFill.style.strokeDashoffset = (
            RING_CIRCUMFERENCE * 0.72
          ).toFixed(2);
        }
      }
    } else {
      refs.meta.textContent = metaText;
    }

    if (!toastHost.isConnected) {
      document.documentElement.append(toastHost);
    }
    if (durationMs > 0) {
      toastTimer = setTimeout(() => {
        refs.box.classList.add("leaving");
        toastHideTimer = setTimeout(() => {
          toastHost?.remove();
          toastTone = null;
        }, 170);
      }, durationMs);
    }
  };

  const hideToastImmediate = () => {
    clearTimeout(toastTimer);
    clearTimeout(toastHideTimer);
    toastHost?.remove();
    toastTone = null;
  };

  let activeKeyHandler = null;
  let hiddenOverlayRecords = [];

  const READER_OVERLAY_HOSTS = new Set([
    "read.amazon.co.jp",
    "read.amazon.com",
  ]);

  // 書籍本文（大きな canvas / img / iframe）を含むコンテナは絶対に隠さない
  const containsMainMedia = (el) => {
    const media = el.querySelectorAll("canvas, img, iframe");
    for (const m of media) {
      const r = m.getBoundingClientRect();
      if (r.width >= 180 && r.height >= 180) return true;
    }
    return false;
  };

  // 電子書籍リーダー等で本文に被さるヘッダー・フッター・ページ送りボタンを撮影時だけ一時非表示にする
  const hideReaderOverlays = () => {
    restoreReaderOverlays();
    if (!READER_OVERLAY_HOSTS.has(location.hostname)) return;

    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const candidates = new Set();

    const chromeSelectors = [
      "ion-header",
      "ion-footer",
      "header",
      "footer",
      "[role='banner']",
      "[role='contentinfo']",
      "[role='toolbar']",
      "[role='status']",
      "#top-chrome",
      "#bottom-chrome",
      "[class*='chevron']",
      "[class*='scrubber']",
      "[class*='bookmark']",
      "[class*='reader-header']",
      "[class*='reader-footer']",
      "[class*='running-header']",
      "[class*='title-bar']",
      "[class*='page-number']",
      "[class*='location']",
      "[data-testid*='header']",
      "[data-testid*='footer']",
      "[data-testid*='chrome']",
      "[data-testid*='chevron']",
      "[data-testid*='bookmark']",
      "[data-testid*='title']",
      "[data-testid*='page']",
    ].join(", ");

    const collectFromRoot = (root) => {
      for (const el of root.querySelectorAll(chromeSelectors)) {
        candidates.add(el);
      }
      // クラス名が変わっても画面端のボタン・スライダー類を拾えるようフォールバック検出
      for (const el of root.querySelectorAll(
        "button, [role='button'], [role='slider'], input[type='range']"
      )) {
        const r = el.getBoundingClientRect();
        if (r.width <= 0 || r.height <= 0) continue;
        const nearEdge =
          r.top < 84 ||
          r.bottom > vh - 104 ||
          r.left < 96 ||
          r.right > vw - 96;
        if (nearEdge && r.width < vw * 0.5 && r.height < vh * 0.3) {
          candidates.add(el);
        }
      }
      // 画面最上部・最下部（64px以内）にあるリーダーのタイトルやページ数などの薄い UI 要素をすべて検出
      // （本文自体は大きな canvas / img / iframe なので containsMainMedia で安全に除外される）
      for (const el of root.querySelectorAll(
        "div, span, p, h1, h2, h3, ion-title, ion-text, ion-label"
      )) {
        const r = el.getBoundingClientRect();
        if (r.width <= 0 || r.height <= 0 || r.height > 64) continue;
        const inTopStrip = r.top >= -4 && r.bottom <= 64;
        const inBottomStrip = r.top >= vh - 64 && r.bottom <= vh + 4;
        if (!inTopStrip && !inBottomStrip) continue;
        if ((el.textContent || "").trim().length > 0) {
          candidates.add(el);
        }
      }
      // オープン Shadow DOM があれば内部も探索
      for (const host of root.querySelectorAll("*")) {
        if (host.shadowRoot) collectFromRoot(host.shadowRoot);
      }
    };

    collectFromRoot(document);

    for (const el of candidates) {
      if (
        el === document.documentElement ||
        el === document.body ||
        el.tagName === "ION-APP" ||
        el.tagName === "ION-CONTENT"
      ) {
        continue;
      }
      const r = el.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) continue;
      // 画面中央を大きく覆う要素や本文メディアを含む要素はスキップ
      if (r.height > vh * 0.35 && r.width > vw * 0.35) continue;
      if (containsMainMedia(el)) continue;

      hiddenOverlayRecords.push({
        el,
        prevValue: el.style.getPropertyValue("visibility"),
        prevPriority: el.style.getPropertyPriority("visibility"),
      });
      el.style.setProperty("visibility", "hidden", "important");
    }
  };

  const restoreReaderOverlays = () => {
    if (hiddenOverlayRecords.length === 0) return;
    for (const { el, prevValue, prevPriority } of hiddenOverlayRecords) {
      if (prevValue) {
        el.style.setProperty("visibility", prevValue, prevPriority);
      } else {
        el.style.removeProperty("visibility");
      }
    }
    hiddenOverlayRecords = [];
  };

  const removeOverlay = () => {
    if (overlayHost) {
      overlayHost.remove();
      overlayHost = null;
    }
    if (activeKeyHandler) {
      window.removeEventListener("keydown", activeKeyHandler, true);
      activeKeyHandler = null;
    }
  };

  // オーバーレイ除去後の再描画が確実に反映されるまで待つ（映り込み防止）
  const waitUntilCleanPaint = () =>
    new Promise((resolve) =>
      requestAnimationFrame(() =>
        requestAnimationFrame(() => setTimeout(resolve, 16))
      )
    );

  let cancelRequested = false;

  const cancelRunningOcr = () => {
    if (!running || cancelRequested) return;
    cancelRequested = true;
    chrome.runtime.sendMessage({ type: "ocr:cancel" }).catch(() => {});
    showToast("キャンセル中...", "info", 0, 0);
  };

  const onRunningKeyDown = (e) => {
    if (e.key === "Escape" && running) {
      e.preventDefault();
      e.stopPropagation();
      cancelRunningOcr();
    }
  };

  const overlapsToastArea = (rect) => {
    const toastLeft = window.innerWidth - 272;
    const toastTop = window.innerHeight - 80;
    return rect.x + rect.width > toastLeft && rect.y + rect.height > toastTop;
  };

  const runOcr = async (rect) => {
    if (running) return;
    running = true;
    cancelRequested = false;
    window.addEventListener("keydown", onRunningKeyDown, true);
    // 選択範囲が右下のトースト位置と被らなければ、撮影待ちせずに即座に表示する
    if (!overlapsToastArea(rect)) {
      showToast("OCRを準備中...", "info", 0, 0);
    }
    try {
      const response = await chrome.runtime.sendMessage({
        type: "ocr:capture",
        rect,
        dpr: window.devicePixelRatio || 1,
        dir: settings.dir,
      });

      if (response?.cancelled || cancelRequested) {
        showToast("キャンセルしました", "cancel", 1400);
        return;
      }

      if (!response?.ok) {
        showToast(
          `OCR失敗: ${response?.error || "不明なエラー"}`,
          "error",
          4000
        );
        return;
      }

      const text = (response.text || "").trim();
      if (!text) {
        showToast("テキストを認識できませんでした", "error", 3000);
        return;
      }

      const ok = response.copied ? true : await copyText(text);
      showToast(
        ok ? "コピーしました" : "クリップボードへのコピーに失敗しました",
        ok ? "ok" : "error",
        2200,
        null,
        ok ? `${text.length}文字` : ""
      );
    } catch (err) {
      showToast(
        `OCR失敗: ${err?.message || String(err)}`,
        "error",
        4000
      );
    } finally {
      window.removeEventListener("keydown", onRunningKeyDown, true);
      restoreReaderOverlays();
      cancelRequested = false;
      running = false;
    }
  };

  const openOverlay = async () => {
    // 処理中に再起動された場合は既存の進捗トーストを壊さないようそのまま無視する
    if (running) return;
    if (overlayHost) {
      removeOverlay();
      return;
    }

    await loadSettings();
    chrome.runtime.sendMessage({ type: "ocr:warm" }).catch(() => {});

    const host = document.createElement("div");
    host.id = "mojisnap-overlay-host";
    host.style.cssText =
      "position: fixed; inset: 0; z-index: 2147483647; pointer-events: auto;";

    const shadow = host.attachShadow({ mode: "closed" });
    shadow.innerHTML = `
      <style>
        @keyframes backdropIn {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        @keyframes dockIn {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        @keyframes summaryPop {
          0% { opacity: 0; transform: translateY(4px); }
          100% { opacity: 1; transform: translateY(0); }
        }
        * {
          box-sizing: border-box;
        }
        .backdrop {
          position: fixed;
          inset: 0;
          background: rgba(10, 12, 16, 0.34);
          cursor: crosshair;
          user-select: none;
          -webkit-user-select: none;
          animation: backdropIn 0.16s ease-out;
          transition: background 0.14s ease;
        }
        .backdrop.dragging {
          background: transparent;
        }
        .guide-x,
        .guide-y {
          position: fixed;
          pointer-events: none;
          opacity: 0;
          transition: opacity 0.1s ease;
          z-index: 1;
        }
        .guide-x {
          left: 0;
          right: 0;
          height: 1px;
          background: rgba(255, 255, 255, 0.28);
        }
        .guide-y {
          top: 0;
          bottom: 0;
          width: 1px;
          background: rgba(255, 255, 255, 0.28);
        }
        .guide-x.visible,
        .guide-y.visible {
          opacity: 1;
        }
        .selection {
          position: fixed;
          display: none;
          border: 1.5px solid rgba(255, 255, 255, 0.92);
          background: transparent;
          box-shadow:
            0 0 0 1px rgba(59, 130, 246, 0.9),
            0 0 0 9999px rgba(10, 12, 16, 0.42);
          pointer-events: none;
          z-index: 2;
        }
        .corner {
          position: absolute;
          width: 10px;
          height: 10px;
          border-color: #60a5fa;
          border-style: solid;
          border-width: 0;
        }
        .corner.tl { top: -2px; left: -2px; border-top-width: 2.5px; border-left-width: 2.5px; }
        .corner.tr { top: -2px; right: -2px; border-top-width: 2.5px; border-right-width: 2.5px; }
        .corner.bl { bottom: -2px; left: -2px; border-bottom-width: 2.5px; border-left-width: 2.5px; }
        .corner.br { bottom: -2px; right: -2px; border-bottom-width: 2.5px; border-right-width: 2.5px; }
        .size-badge {
          position: absolute;
          right: 0;
          bottom: -26px;
          background: rgba(18, 20, 26, 0.88);
          border: 1px solid rgba(255, 255, 255, 0.14);
          color: #e5e7eb;
          font: 500 11px/1 ui-monospace, SFMono-Regular, Menlo, monospace;
          padding: 4px 7px;
          border-radius: 6px;
          white-space: nowrap;
        }
        .size-badge.inside {
          bottom: 6px;
          right: 6px;
        }

        /* 右下のコンパクトなドック */
        .dock {
          position: fixed;
          right: 20px;
          bottom: 20px;
          z-index: 3;
          display: flex;
          flex-direction: column;
          align-items: flex-end;
          gap: 8px;
          font: 500 12px/1.2 -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
          -webkit-font-smoothing: antialiased;
          color: #f3f4f6;
          animation: dockIn 0.18s cubic-bezier(0.22, 1, 0.36, 1);
          transition: opacity 0.14s ease, transform 0.14s ease;
        }
        .dock.hidden {
          opacity: 0;
          transform: translateY(4px);
          pointer-events: none;
        }

        /* 設定パネル（開閉とも滑らかにアニメーション） */
        .panel {
          display: flex;
          flex-direction: column;
          gap: 10px;
          width: 256px;
          padding: 12px;
          border-radius: 14px;
          background: rgba(18, 20, 26, 0.9);
          backdrop-filter: blur(16px);
          -webkit-backdrop-filter: blur(16px);
          border: 1px solid rgba(255, 255, 255, 0.14);
          box-shadow: 0 16px 40px rgba(0, 0, 0, 0.45);
          opacity: 0;
          visibility: hidden;
          pointer-events: none;
          transform: translateY(8px);
          transition:
            opacity 0.18s cubic-bezier(0.22, 1, 0.36, 1),
            transform 0.2s cubic-bezier(0.22, 1, 0.36, 1),
            visibility 0.2s;
        }
        .panel.open {
          opacity: 1;
          visibility: visible;
          pointer-events: auto;
          transform: translateY(0);
        }
        .row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
        }
        .row-label {
          color: #9ca3af;
          font-size: 11px;
          font-weight: 600;
          letter-spacing: 0.04em;
          flex: 0 0 30px;
        }
        .seg {
          position: relative;
          flex: 1;
          display: flex;
          padding: 3px;
          border-radius: 9px;
          background: rgba(255, 255, 255, 0.08);
          box-shadow: inset 0 1px 2px rgba(0, 0, 0, 0.25);
        }
        .seg-thumb {
          position: absolute;
          top: 3px;
          bottom: 3px;
          left: 0;
          border-radius: 6.5px;
          background: #ffffff;
          box-shadow: 0 2px 6px rgba(0, 0, 0, 0.28);
          pointer-events: none;
          z-index: 0;
          will-change: transform, width;
        }
        .seg.ready .seg-thumb {
          transition:
            transform 0.26s cubic-bezier(0.22, 1, 0.36, 1),
            width 0.26s cubic-bezier(0.22, 1, 0.36, 1);
        }
        .seg-btn {
          position: relative;
          z-index: 1;
          flex: 1;
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 5px;
          border: none;
          background: transparent;
          color: #cbd5e1;
          padding: 6px 8px;
          border-radius: 6.5px;
          font: inherit;
          font-weight: 600;
          cursor: pointer;
          transition: color 0.2s ease, opacity 0.2s ease, transform 0.1s ease;
        }
        .seg-btn:hover:not(.active) {
          color: #ffffff;
        }
        .seg-btn:active {
          transform: scale(0.96);
        }
        .seg-btn.active {
          color: #111827;
        }
        .panel-foot {
          display: flex;
          justify-content: space-between;
          padding-top: 7px;
          border-top: 1px solid rgba(255, 255, 255, 0.08);
          color: #9ca3af;
          font-size: 11px;
        }

        .pill {
          display: flex;
          align-items: center;
          gap: 4px;
          padding: 4px 5px 4px 10px;
          border-radius: 999px;
          background: rgba(18, 20, 26, 0.86);
          backdrop-filter: blur(14px);
          -webkit-backdrop-filter: blur(14px);
          border: 1px solid rgba(255, 255, 255, 0.14);
          box-shadow: 0 10px 28px rgba(0, 0, 0, 0.38);
          transition: border-color 0.16s ease;
        }
        .pill.open {
          border-color: rgba(96, 165, 250, 0.45);
        }
        .mode-btn {
          display: flex;
          align-items: center;
          gap: 7px;
          border: none;
          background: transparent;
          color: #f3f4f6;
          font: inherit;
          padding: 4px 6px 4px 2px;
          border-radius: 999px;
          cursor: pointer;
          transition: color 0.12s;
        }
        .mode-btn:hover {
          color: #ffffff;
        }
        .dir-icon {
          display: flex;
          align-items: center;
          justify-content: center;
          color: #60a5fa;
          transition: transform 0.28s cubic-bezier(0.22, 1, 0.36, 1);
        }
        .dir-icon.vert {
          transform: rotate(90deg);
        }
        .summary {
          display: inline-block;
        }
        .summary.pop {
          animation: summaryPop 0.2s cubic-bezier(0.22, 1, 0.36, 1);
        }
        .chevron {
          color: #9ca3af;
          transition: transform 0.22s cubic-bezier(0.22, 1, 0.36, 1), color 0.16s ease;
        }
        .pill.open .chevron {
          transform: rotate(180deg);
          color: #f3f4f6;
        }
        .cancel-btn {
          width: 24px;
          height: 24px;
          border: none;
          border-radius: 50%;
          background: rgba(255, 255, 255, 0.08);
          color: #d1d5db;
          display: flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          transition: background 0.14s, color 0.14s, transform 0.1s;
        }
        .cancel-btn:hover {
          background: rgba(239, 68, 68, 0.85);
          color: #fff;
        }
        .cancel-btn:active {
          transform: scale(0.92);
        }
      </style>
      <div class="backdrop"></div>
      <div class="guide-x"></div>
      <div class="guide-y"></div>
      <div class="selection">
        <span class="corner tl"></span>
        <span class="corner tr"></span>
        <span class="corner bl"></span>
        <span class="corner br"></span>
        <span class="size-badge"></span>
      </div>
      <div class="dock">
        <div class="panel">
          <div class="row">
            <span class="row-label">方向</span>
            <div class="seg dir-seg">
              <div class="seg-thumb"></div>
            </div>
          </div>
          <div class="panel-foot">
            <span>V: 方向切替</span>
            <span>Esc: 終了</span>
          </div>
        </div>
        <div class="pill">
          <button type="button" class="mode-btn" title="OCR設定を開く">
            <span class="dir-icon" aria-hidden="true">
              <svg width="13" height="13" viewBox="0 0 14 14" fill="none">
                <path d="M2 3.5h10M2 7h10M2 10.5h6.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>
              </svg>
            </span>
            <span class="summary"></span>
            <svg class="chevron" width="12" height="12" viewBox="0 0 12 12" fill="none">
              <path d="M3 7.5L6 4.5L9 7.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
            </svg>
          </button>
          <button type="button" class="cancel-btn" title="終了 (Esc)" aria-label="終了">
            <svg width="11" height="11" viewBox="0 0 12 12" fill="none">
              <path d="M2.5 2.5l7 7M9.5 2.5l-7 7" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>
            </svg>
          </button>
        </div>
      </div>
    `;

    const backdrop = shadow.querySelector(".backdrop");
    const guideX = shadow.querySelector(".guide-x");
    const guideY = shadow.querySelector(".guide-y");
    const selectionEl = shadow.querySelector(".selection");
    const sizeBadge = shadow.querySelector(".size-badge");
    const dock = shadow.querySelector(".dock");
    const panel = shadow.querySelector(".panel");
    const pill = shadow.querySelector(".pill");
    const modeBtn = shadow.querySelector(".mode-btn");
    const dirIcon = shadow.querySelector(".dir-icon");
    const summaryEl = shadow.querySelector(".summary");
    const dirSeg = shadow.querySelector(".dir-seg");
    const dirThumb = dirSeg.querySelector(".seg-thumb");
    const cancelBtn = shadow.querySelector(".cancel-btn");

    // ボタンは一度だけ生成し、選択時はスライディングサムだけを滑らかに動かす
    const dirBtns = new Map();
    for (const opt of DIR_MODES) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "seg-btn";
      btn.textContent = opt.label;
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        applySettings({ dir: opt.id });
      });
      dirSeg.append(btn);
      dirBtns.set(opt.id, btn);
    }

    let panelOpen = false;
    const setPanelOpen = (open) => {
      panelOpen = open;
      panel.classList.toggle("open", open);
      pill.classList.toggle("open", open);
    };

    const moveThumb = (thumb, btn) => {
      if (!btn) return;
      thumb.style.width = `${btn.offsetWidth}px`;
      thumb.style.transform = `translateX(${btn.offsetLeft}px)`;
    };

    const syncControls = (animateSummary = false) => {
      const nextText = formatSummary();
      if (animateSummary && summaryEl.textContent !== nextText) {
        summaryEl.classList.remove("pop");
        void summaryEl.offsetWidth;
        summaryEl.classList.add("pop");
      }
      summaryEl.textContent = nextText;
      dirIcon.classList.toggle("vert", settings.dir === "v");

      for (const [id, btn] of dirBtns) {
        btn.classList.toggle("active", id === settings.dir);
      }

      moveThumb(dirThumb, dirBtns.get(settings.dir));
    };

    const applySettings = (next) => {
      saveSettings(next);
      syncControls(true);
    };

    dock.addEventListener("pointerdown", (e) => e.stopPropagation());
    dock.addEventListener("pointerenter", () => {
      guideX.classList.remove("visible");
      guideY.classList.remove("visible");
    });
    modeBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      setPanelOpen(!panelOpen);
    });
    cancelBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      removeOverlay();
    });

    let startX = 0;
    let startY = 0;
    let dragging = false;

    const updateSelection = (x1, y1, x2, y2) => {
      const x = Math.min(x1, x2);
      const y = Math.min(y1, y2);
      const width = Math.abs(x2 - x1);
      const height = Math.abs(y2 - y1);
      selectionEl.style.left = `${x}px`;
      selectionEl.style.top = `${y}px`;
      selectionEl.style.width = `${width}px`;
      selectionEl.style.height = `${height}px`;
      sizeBadge.textContent = `${Math.round(width)} × ${Math.round(height)}`;
      const nearBottom = y + height + 34 > window.innerHeight;
      sizeBadge.classList.toggle("inside", nearBottom && height > 36);
      return { x, y, width, height };
    };

    const resetDragVisual = () => {
      selectionEl.style.display = "none";
      backdrop.classList.remove("dragging");
      dock.classList.remove("hidden");
    };

    backdrop.addEventListener("pointermove", (e) => {
      if (!dragging) {
        guideX.style.top = `${e.clientY}px`;
        guideY.style.left = `${e.clientX}px`;
        guideX.classList.add("visible");
        guideY.classList.add("visible");
        return;
      }
      updateSelection(startX, startY, e.clientX, e.clientY);
    });

    backdrop.addEventListener("pointerleave", () => {
      if (!dragging) {
        guideX.classList.remove("visible");
        guideY.classList.remove("visible");
      }
    });

    backdrop.addEventListener("pointerdown", (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      if (panelOpen) setPanelOpen(false);
      dragging = true;
      startX = e.clientX;
      startY = e.clientY;
      backdrop.setPointerCapture(e.pointerId);
      guideX.classList.remove("visible");
      guideY.classList.remove("visible");
      backdrop.classList.add("dragging");
      dock.classList.add("hidden");
      selectionEl.style.display = "block";
      updateSelection(startX, startY, startX, startY);
    });

    const finishDrag = async (e) => {
      if (!dragging) return;
      dragging = false;
      const rect = updateSelection(startX, startY, e.clientX, e.clientY);
      if (rect.width < 10 || rect.height < 10) {
        resetDragVisual();
        return;
      }
      removeOverlay();
      hideReaderOverlays();
      if (overlapsToastArea(rect)) {
        hideToastImmediate();
      }
      await waitUntilCleanPaint();
      await runOcr(rect);
    };

    backdrop.addEventListener("pointerup", finishDrag);
    backdrop.addEventListener("pointercancel", () => {
      dragging = false;
      resetDragVisual();
    });

    activeKeyHandler = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        if (panelOpen) {
          setPanelOpen(false);
        } else {
          removeOverlay();
        }
        return;
      }
      if (!dragging && !e.metaKey && !e.ctrlKey && !e.altKey) {
        if (e.key === "v" || e.key === "V") {
          e.preventDefault();
          e.stopPropagation();
          const idx = DIR_MODES.findIndex((m) => m.id === settings.dir);
          const nextDir = DIR_MODES[(idx + 1) % DIR_MODES.length].id;
          applySettings({ dir: nextDir });
        }
      }
    };

    overlayHost = host;
    document.documentElement.append(host);
    // DOM 追加直後に初期位置を反映し、次フレームからスライド遷移を有効化する
    syncControls(false);
    requestAnimationFrame(() => {
      dirSeg.classList.add("ready");
    });
    window.addEventListener("keydown", activeKeyHandler, true);
  };

  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (msg?.type === "ocr:toggle") {
      const willOpen = !overlayHost && !running;
      openOverlay();
      sendResponse({ ok: true, open: willOpen });
    } else if (msg?.type === "ocr:close") {
      removeOverlay();
      sendResponse({ ok: true });
    } else if (msg?.type === "ocr:captured") {
      restoreReaderOverlays();
      if (running && !cancelRequested && !toastHost?.isConnected) {
        showToast("OCRを準備中...", "info", 0, 0);
      }
      sendResponse({ ok: true });
    } else if (msg?.type === "ocr:progress") {
      // OCR 完了後・キャンセル要求後に遅延到着した進捗でトーストを上書きしない
      if (running && !cancelRequested) {
        showToast(
          msg.status || "OCR認識中...",
          "info",
          0,
          typeof msg.progress === "number" ? msg.progress : 0
        );
      }
      sendResponse({ ok: true });
    }
    return false;
  });
})();
