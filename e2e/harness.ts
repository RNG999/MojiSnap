import type { Page } from "@playwright/test";

/** What the harnessed page exposes to a test: the content script's shadow root and a way to message it. */
export interface ContentHarness {
  mojisnapShadow?: ShadowRoot;
  mojisnapSend: (msg: unknown) => unknown;
  mojisnapSafetyViolations: number;
  chrome: unknown;
}

/**
 * Prepares an ordinary page to run dist/content.js without the extension: stubs the chrome APIs
 * the content script uses, serves `storedHistory` as the saved clips, and keeps the shadow root.
 */
export function installContentHarness(
  page: Page,
  storedHistory: readonly unknown[],
): Promise<void> {
  return page.evaluate((history) => {
    const g = globalThis as unknown as ContentHarness;
    g.mojisnapSafetyViolations = 0;
    const origAttachShadow = Element.prototype.attachShadow;
    Element.prototype.attachShadow = function (init: ShadowRootInit): ShadowRoot {
      const root = origAttachShadow.call(this, init);
      if (this.id === "mojisnap-root-host") {
        g.mojisnapShadow = root;
        // MTL Safety monitor: Box !(overlayVisible && clipboardVisible) across all intermediate DOM mutations
        const observer = new MutationObserver(() => {
          const hasOverlay = Boolean(root.querySelector('button[aria-label="終了"]'));
          const hasClipboard = root.querySelector('[data-panel="clipboard"]') !== null;
          if (hasOverlay && hasClipboard) {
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
    g.chrome = {
      runtime: {
        id: "test-ext",
        lastError: undefined,
        onMessage: { addListener: (fn: Listener) => listeners.push(fn) },
        sendMessage: () => Promise.resolve({ ok: true }),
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
        onChanged: { addListener: () => {} },
      },
    };
  }, storedHistory);
}
