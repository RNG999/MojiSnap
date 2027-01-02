import type { Page } from "@playwright/test";

declare global {
  var mojisnapShadow: ShadowRoot | undefined;
  var mojisnapSend: (msg: unknown) => unknown;
  var mojisnapSafetyViolations: number;
  var mojisnapSentMsgs: unknown[];
  var mojisnapStoreClips: (clips: readonly unknown[]) => void;
  var ort: { readonly InferenceSession?: { readonly create?: unknown } } | undefined;
}

export function installContentHarness(
  page: Page,
  storedHistory: readonly unknown[],
): Promise<void> {
  return page.evaluate((history) => {
    const g = globalThis;
    g.mojisnapSafetyViolations = 0;
    g.mojisnapSentMsgs = [];
    const origAttachShadow = Element.prototype.attachShadow;
    Element.prototype.attachShadow = function (init: ShadowRootInit): ShadowRoot {
      const root = origAttachShadow.call(this, init);
      if (this.id === "mojisnap-root-host") {
        g.mojisnapShadow = root;
        // MTL Safety monitor: Box !(overlayVisible && clipPanelVisible) across all intermediate DOM mutations
        const observer = new MutationObserver(() => {
          const hasOverlay = Boolean(root.querySelector('button[aria-label="終了"]'));
          const hasClipPanel = root.querySelector('[data-panel="clips"]') !== null;
          if (hasOverlay && hasClipPanel) {
            g.mojisnapSafetyViolations += 1;
          }
        });
        observer.observe(root, { childList: true, subtree: true, attributes: true });
      }
      return root;
    };
    type Listener = (msg: unknown, sender: unknown, sendResponse: (r?: unknown) => void) => void;
    const listeners: Listener[] = [];
    g.mojisnapSend = (msg: unknown) => {
      let reply: unknown;
      for (const fn of listeners) {
        fn(msg, { id: "test-ext" }, (res) => {
          reply = res;
        });
      }
      return reply;
    };
    Reflect.set(g, "chrome", {
      runtime: {
        id: "test-ext",
        lastError: undefined,
        onMessage: { addListener: (fn: Listener) => listeners.push(fn) },
        sendMessage: (msg: unknown) => {
          g.mojisnapSentMsgs.push(msg);
          return Promise.resolve({ ok: true });
        },
      },
      storage: {
        local: {
          get: (_k: unknown, cb?: (r: Record<string, unknown>) => void) => {
            const seeded = { mojisnap_history: history };
            cb?.(seeded);
            return Promise.resolve(seeded);
          },
          set: () => Promise.resolve(),
        },
        session: {
          get: (_k: unknown, cb?: (r: Record<string, unknown>) => void) => {
            cb?.({});
            return Promise.resolve({});
          },
        },
        onChanged: {
          addListener: (fn: (changes: Record<string, unknown>, area: string) => void) => {
            g.mojisnapStoreClips = (clips) =>
              fn({ mojisnap_history: { newValue: clips } }, "local");
          },
        },
      },
    });
  }, storedHistory);
}
