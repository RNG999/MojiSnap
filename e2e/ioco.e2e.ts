import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { chromium, expect, test } from "@playwright/test";
import type { ContentMsg } from "../src/app/model/content/msg";
import { INITIAL_CONTENT_MODEL, type ContentModel } from "../src/app/model/content/state";
import { resolveKeydownMsg, updateContent } from "../src/app/model/content/update";
import { maybe } from "../src/shared/model";

const DIST_DIR = path.resolve("dist");
const CHROMIUM_PATH = fs.existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined;

type ObservedPanel = "closed" | "overlay" | "clipboard";

type IocoInput =
  | { readonly kind: "msg"; readonly type: "ocr:toggle" | "clipboard:toggle" | "ocr:close" }
  | { readonly kind: "key"; readonly key: "Escape" | "c" | "s" | "v" };

interface IocoGlobal {
  mojisnapShadow?: ShadowRoot;
  mojisnapSend: (msg: unknown) => unknown;
  mojisnapSafetyViolations: number;
  chrome: unknown;
}

const IOCO_TRACE: readonly IocoInput[] = [
  { kind: "msg", type: "ocr:toggle" },
  { kind: "key", key: "v" },
  { kind: "key", key: "c" },
  { kind: "key", key: "s" },
  { kind: "key", key: "Escape" },
  { kind: "msg", type: "clipboard:toggle" },
  { kind: "key", key: "Escape" },
  { kind: "msg", type: "ocr:toggle" },
  { kind: "msg", type: "ocr:close" },
  { kind: "msg", type: "clipboard:toggle" },
  { kind: "msg", type: "clipboard:toggle" },
];

function stepSpecModel(model: ContentModel, input: IocoInput): ContentModel {
  if (input.kind === "msg") {
    const msgMap: Record<typeof input.type, ContentMsg> = {
      "ocr:toggle": { kind: "ToggleOverlay" },
      "clipboard:toggle": { kind: "ToggleClipboard" },
      "ocr:close": { kind: "CloseOverlay" },
    };
    return updateContent(model, msgMap[input.type])[0];
  }
  return maybe(
    model,
    (msg) => updateContent(model, msg)[0],
    resolveKeydownMsg(model, input.key, false),
  );
}

function startBlankServer(): Promise<{
  readonly url: string;
  readonly close: () => Promise<void>;
}> {
  return new Promise((resolve) => {
    const server = http.createServer((_req, res) => {
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      res.end("<!doctype html><html lang='ja'><body><p>ioco fixture</p></body></html>");
    });
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      const port = typeof addr === "object" && addr ? addr.port : 0;
      resolve({
        url: `http://127.0.0.1:${port}/`,
        close: () => new Promise<void>((done) => server.close(() => done())),
      });
    });
  });
}

test("ioco conformance: real Chromium Shadow DOM refines ContentModel Mealy specification across input traces", async () => {
  const fixture = await startBlankServer();
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "mojisnap-ioco-"));
  const userDataDir = path.join(tmpRoot, "profile");
  const xdgConfig = path.join(tmpRoot, "cfg");
  const xdgCache = path.join(tmpRoot, "cache");
  fs.mkdirSync(userDataDir, { recursive: true });
  fs.mkdirSync(xdgConfig, { recursive: true });
  fs.mkdirSync(xdgCache, { recursive: true });

  const context = await chromium.launchPersistentContext(userDataDir, {
    ...(CHROMIUM_PATH ? { executablePath: CHROMIUM_PATH } : {}),
    headless: false,
    args: [
      "--headless=new",
      "--no-sandbox",
      "--disable-gpu",
      "--disable-crash-reporter",
      `--disable-extensions-except=${DIST_DIR}`,
      `--load-extension=${DIST_DIR}`,
    ],
    env: { ...process.env, XDG_CONFIG_HOME: xdgConfig, XDG_CACHE_HOME: xdgCache },
  });

  try {
    const page = await context.newPage();
    await page.goto(fixture.url, { waitUntil: "domcontentloaded" });

    await page.evaluate(() => {
      const g = globalThis as unknown as IocoGlobal;
      g.mojisnapSafetyViolations = 0;
      const origAttachShadow = Element.prototype.attachShadow;
      Element.prototype.attachShadow = function (init: ShadowRootInit): ShadowRoot {
        const root = origAttachShadow.call(this, init);
        if (this.id === "mojisnap-root-host") {
          g.mojisnapShadow = root;
          // MTL Safety monitor: Box !(overlayVisible && clipboardVisible) across all intermediate DOM mutations
          const observer = new MutationObserver(() => {
            const hasOverlay = Boolean(root.querySelector('button[aria-label="終了"]'));
            const hasClipboard = Array.from(root.querySelectorAll("button")).some(
              (el) => el.textContent === "空行",
            );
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
              cb?.({});
              return Promise.resolve({});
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
    });

    await page.addScriptTag({ path: path.join(DIST_DIR, "content.js") });
    await expect(page.locator("#mojisnap-root-host")).toBeAttached({ timeout: 5_000 });

    const observeBrowserPanel = (): Promise<ObservedPanel> =>
      page.evaluate(() => {
        const shadow = (globalThis as unknown as IocoGlobal).mojisnapShadow;
        if (shadow?.querySelector('button[aria-label="終了"]')) {
          return "overlay";
        }
        const hasClipboardBtn = Array.from(shadow?.querySelectorAll("button") ?? []).some(
          (el) => el.textContent === "空行",
        );
        return hasClipboardBtn ? "clipboard" : "closed";
      });

    // Timed ioco (Briones & Brinksma 2004) + MTL (Koymans 1990):
    // 1. Bounded liveness: Box(input -> Diamond_[0, 500ms](observed == spec.panel.kind)) via expect.poll
    // 2. Continuous safety: Box !(overlay && clipboard) via MutationObserver during every transition
    let specModel = INITIAL_CONTENT_MODEL;
    await expect.poll(observeBrowserPanel, { timeout: 500 }).toBe(specModel.panel.kind);

    for (const [idx, input] of IOCO_TRACE.entries()) {
      specModel = stepSpecModel(specModel, input);
      if (input.kind === "msg") {
        await page.evaluate(
          (type) => (globalThis as unknown as IocoGlobal).mojisnapSend({ type }),
          input.type,
        );
      } else {
        await page.keyboard.press(input.key);
      }
      await expect
        .poll(observeBrowserPanel, {
          timeout: 500,
          message: `tioco/MTL mismatch at step ${idx} (${JSON.stringify(input)})`,
        })
        .toBe(specModel.panel.kind);
    }

    const safetyViolations = await page.evaluate(
      () => (globalThis as unknown as IocoGlobal).mojisnapSafetyViolations,
    );
    expect(safetyViolations).toBe(0);
  } finally {
    await context.close();
    await fixture.close();
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});
