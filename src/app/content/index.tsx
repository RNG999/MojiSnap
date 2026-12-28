import { createRoot } from "react-dom/client";
import type { RuntimeMessage } from "../../shared/api";
import { App, type MessageHandler } from "./App";

// scripts/build.mjs の inlineContentCssPlugin が vanilla-extract 出力 CSS へ置換する
const INLINE_CSS = "__MOJISNAP_INLINE_CSS__";

declare global {
  interface Window {
    mojisnapMounted?: boolean;
  }
}

if (!window.mojisnapMounted) {
  window.mojisnapMounted = true;

  let activeHandler: MessageHandler | null = null;
  const pendingQueue: RuntimeMessage[] = [];

  chrome.runtime.onMessage.addListener((msg: RuntimeMessage, _sender, sendResponse) => {
    if (activeHandler) {
      const res = activeHandler(msg);
      sendResponse(res ?? { ok: true });
    } else {
      pendingQueue.push(msg);
      sendResponse({ ok: true, open: msg.type === "ocr:toggle" });
    }
    return false;
  });

  const registerHandler = (handler: MessageHandler | null): void => {
    activeHandler = handler;
    if (handler && pendingQueue.length > 0) {
      const queued = pendingQueue.splice(0, pendingQueue.length);
      for (const msg of queued) {
        handler(msg);
      }
    }
  };

  const host = document.createElement("div");
  host.id = "mojisnap-root-host";
  host.style.cssText = "position: fixed; inset: 0; z-index: 2147483647; pointer-events: none;";

  const shadow = host.attachShadow({ mode: "closed" });

  const styleEl = document.createElement("style");
  styleEl.textContent = INLINE_CSS;
  shadow.append(styleEl);

  const mountEl = document.createElement("div");
  shadow.append(mountEl);

  document.documentElement.append(host);

  createRoot(mountEl).render(<App registerMessageHandler={registerHandler} />);
}
