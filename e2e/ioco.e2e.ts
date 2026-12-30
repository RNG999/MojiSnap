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
import { stubExtensionApis, type ContentPageGlobal } from "./stubs";

const DIST_DIR = path.resolve("dist");
const CHROMIUM_PATH = fs.existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined;

type ObservedPanel = "closed" | "overlay" | "clipboard";

type IocoInput =
  | { readonly kind: "msg"; readonly message: "ocr:toggle" | "clipboard:toggle" | "ocr:close" }
  | { readonly kind: "key"; readonly key: "Escape" | "c" | "s" | "v" };

// A 1x1 PNG. Stored thumbnails are shown only when they are raster image data URLs.
const SAFE_THUMB =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGNgYGD4DwABBAEAX+XDSwAAAABJRU5ErkJggg==";
const STORED_HISTORY = [
  { id: "clip-1", text: "ネコと犬", thumb: "", createdAt: 100 },
  { id: "clip-2", text: "会議メモ 2026", thumb: "", createdAt: 200 },
  { id: "clip-3", text: "写真つき", thumb: SAFE_THUMB, createdAt: 300 },
  {
    id: "clip-4",
    text: "SVG つき",
    thumb: "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciLz4=",
    createdAt: 400,
  },
];

const IOCO_TRACE: readonly IocoInput[] = [
  { kind: "msg", message: "ocr:toggle" },
  { kind: "key", key: "v" },
  { kind: "key", key: "c" },
  { kind: "key", key: "s" },
  { kind: "key", key: "Escape" },
  { kind: "msg", message: "clipboard:toggle" },
  { kind: "key", key: "Escape" },
  { kind: "msg", message: "ocr:toggle" },
  { kind: "msg", message: "ocr:close" },
  { kind: "msg", message: "clipboard:toggle" },
  { kind: "msg", message: "clipboard:toggle" },
];

function stepSpecModel(model: ContentModel, input: IocoInput): ContentModel {
  if (input.kind === "msg") {
    const msgMap: Record<typeof input.message, ContentMsg> = {
      "ocr:toggle": { kind: "ToggleOverlay" },
      "clipboard:toggle": { kind: "ToggleClipboard" },
      "ocr:close": { kind: "CloseOverlay" },
    };
    return updateContent(model, msgMap[input.message])[0];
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

    await stubExtensionApis(page, STORED_HISTORY);

    await page.addScriptTag({ path: path.join(DIST_DIR, "content.js") });
    await expect(page.locator("#mojisnap-root-host")).toBeAttached({ timeout: 5_000 });

    const observeBrowserPanel = (): Promise<ObservedPanel> =>
      page.evaluate(() => {
        const shadow = (globalThis as unknown as ContentPageGlobal).mojisnapShadow;
        if (shadow?.querySelector('button[aria-label="終了"]')) {
          return "overlay";
        }
        return shadow?.querySelector('[data-panel="clipboard"]') ? "clipboard" : "closed";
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
          (kind) => (globalThis as unknown as ContentPageGlobal).mojisnapSend({ kind }),
          input.message,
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
      (globalThis as unknown as ContentPageGlobal).mojisnapSend({ kind: "clipboard:toggle" }),
    );
    await expect.poll(observeBrowserPanel, { timeout: 500 }).toBe("clipboard");

    // Thumbnails: all four stored clips are listed, and only the raster data URL becomes an <img>.
    // The clip stored with "" and the one stored with an SVG data URL show no image at all.
    const observeThumbnails = (): Promise<{
      readonly rows: number;
      readonly sources: readonly string[];
    }> =>
      page.evaluate(() => {
        const shadow = (globalThis as unknown as ContentPageGlobal).mojisnapShadow;
        return {
          rows: shadow?.querySelectorAll('[aria-label="クリップを選択"]').length ?? 0,
          sources: Array.from(shadow?.querySelectorAll("img") ?? []).map((img) => img.src),
        };
      });
    await expect
      .poll(observeThumbnails, { timeout: 500 })
      .toEqual({ rows: 4, sources: [SAFE_THUMB] });

    // Clicking the thumbnail opens the lightbox with the same image; Escape closes it.
    await page.evaluate(() => {
      const shadow = (globalThis as unknown as ContentPageGlobal).mojisnapShadow;
      shadow?.querySelector<HTMLImageElement>('img[aria-label="画像を拡大"]')?.click();
    });
    await expect
      .poll(observeThumbnails, { timeout: 500 })
      .toEqual({ rows: 4, sources: [SAFE_THUMB, SAFE_THUMB] });
    await page.keyboard.press("Escape");
    await expect
      .poll(observeThumbnails, { timeout: 500 })
      .toEqual({ rows: 4, sources: [SAFE_THUMB] });
    await expect.poll(observeBrowserPanel, { timeout: 500 }).toBe("clipboard");

    await page.keyboard.press("/");
    await expect
      .poll(
        () =>
          page.evaluate(() => {
            const shadow = (globalThis as unknown as ContentPageGlobal).mojisnapShadow;
            return shadow?.activeElement?.getAttribute("aria-label") ?? "";
          }),
        { timeout: 500 },
      )
      .toBe("読み取った文字を検索");

    await page.keyboard.type("ねこ");
    await expect
      .poll(
        () =>
          page.evaluate(() => {
            const shadow = (globalThis as unknown as ContentPageGlobal).mojisnapShadow;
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
      const shadow = (globalThis as unknown as ContentPageGlobal).mojisnapShadow;
      shadow?.querySelector<HTMLButtonElement>('button[aria-label="プレビュー"]')?.click();
    });
    await expect
      .poll(
        () =>
          page.evaluate(() => {
            const shadow = (globalThis as unknown as ContentPageGlobal).mojisnapShadow;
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
            const shadow = (globalThis as unknown as ContentPageGlobal).mojisnapShadow;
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
            const shadow = (globalThis as unknown as ContentPageGlobal).mojisnapShadow;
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
            const shadow = (globalThis as unknown as ContentPageGlobal).mojisnapShadow;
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
      () => (globalThis as unknown as ContentPageGlobal).mojisnapSafetyViolations,
    );
    expect(safetyViolations).toBe(0);
  } finally {
    await context.close();
    await fixture.close();
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});
