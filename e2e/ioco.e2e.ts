import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { chromium, expect, test } from "@playwright/test";
import type { ContentMsg } from "../src/app/model/content/msg";
import { INITIAL_CONTENT_MODEL, type ContentModel } from "../src/app/model/content/state";
import { keydownToMsg } from "../src/app/model/content/keymap";
import { updateContent } from "../src/app/model/content/update";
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
  return maybe(model, (msg) => updateContent(model, msg)[0], keydownToMsg(model, input.key, false));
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
              const seeded = {
                mojisnap_history: [
                  { id: "clip-1", text: "ネコと犬", thumb: "", createdAt: 100 },
                  { id: "clip-2", text: "会議メモ 2026", thumb: "", createdAt: 200 },
                ],
              };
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

    // Search interaction & closed-Shadow-DOM keydown safety:
    // 1. Open clipboard -> `/` focuses search input
    // 2. Typing "ねこ" filters katakana "ネコと犬", renders <mark> highlight, and hides "すべて削除"
    // 3. Pressing "s" while focused in search input does NOT open overlay
    // 4. First Escape clears search query; second Escape closes clipboard panel
    await page.evaluate(() =>
      (globalThis as unknown as IocoGlobal).mojisnapSend({ type: "clipboard:toggle" }),
    );
    await expect.poll(observeBrowserPanel, { timeout: 500 }).toBe("clipboard");

    await page.keyboard.press("/");
    await expect
      .poll(
        () =>
          page.evaluate(() => {
            const shadow = (globalThis as unknown as IocoGlobal).mojisnapShadow;
            return shadow?.activeElement?.getAttribute("aria-label") ?? "";
          }),
        { timeout: 500 },
      )
      .toBe("クリップボードを検索");

    await page.keyboard.type("ねこ");
    await expect
      .poll(
        () =>
          page.evaluate(() => {
            const shadow = (globalThis as unknown as IocoGlobal).mojisnapShadow;
            const marks = shadow?.querySelectorAll("mark").length ?? 0;
            const hasClearAll = Boolean(shadow?.querySelector('button[aria-label="すべて削除"]'));
            const rows = shadow?.querySelectorAll('[aria-label="クリップを選択"]').length ?? 0;
            return { marks, hasClearAll, rows };
          }),
        { timeout: 500 },
      )
      .toEqual({ marks: 0, hasClearAll: false, rows: 1 });

    // Opening preview highlights matched text inside PreviewPanel only
    await page.evaluate(() => {
      const shadow = (globalThis as unknown as IocoGlobal).mojisnapShadow;
      shadow?.querySelector<HTMLButtonElement>('button[aria-label="プレビュー"]')?.click();
    });
    await expect
      .poll(
        () =>
          page.evaluate(() => {
            const shadow = (globalThis as unknown as IocoGlobal).mojisnapShadow;
            return Array.from(shadow?.querySelectorAll("mark") ?? []).map((el) => el.textContent);
          }),
        { timeout: 500 },
      )
      .toEqual(["ネコ"]);

    // Close preview via Escape before verifying typing "s" and clearing search
    await page.keyboard.press("Escape");
    await expect
      .poll(
        () =>
          page.evaluate(() => {
            const shadow = (globalThis as unknown as IocoGlobal).mojisnapShadow;
            return shadow?.querySelectorAll("mark").length ?? 0;
          }),
        { timeout: 500 },
      )
      .toBe(0);

    // Re-focus search input; typing "s" inside focused search input must NOT trigger OpenOverlay
    await page.keyboard.press("/");
    await page.keyboard.type("s");
    await expect.poll(observeBrowserPanel, { timeout: 500 }).toBe("clipboard");

    // First Escape clears search query while keeping clipboard open
    await page.keyboard.press("Escape");
    await expect
      .poll(
        () =>
          page.evaluate(() => {
            const shadow = (globalThis as unknown as IocoGlobal).mojisnapShadow;
            const input = shadow?.querySelector<HTMLInputElement>('input[type="search"]');
            return input?.value ?? "missing";
          }),
        { timeout: 500 },
      )
      .toBe("");
    await expect.poll(observeBrowserPanel, { timeout: 500 }).toBe("clipboard");

    // Second Escape exits search input focus (blur) without closing clipboard
    await page.keyboard.press("Escape");
    await expect
      .poll(
        () =>
          page.evaluate(() => {
            const shadow = (globalThis as unknown as IocoGlobal).mojisnapShadow;
            return shadow?.activeElement === null;
          }),
        { timeout: 500 },
      )
      .toBe(true);
    await expect.poll(observeBrowserPanel, { timeout: 500 }).toBe("clipboard");

    // Third Escape closes clipboard panel
    await page.keyboard.press("Escape");
    await expect.poll(observeBrowserPanel, { timeout: 500 }).toBe("closed");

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
