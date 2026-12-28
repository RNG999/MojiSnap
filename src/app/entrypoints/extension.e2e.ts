import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { chromium, expect, test } from "@playwright/test";

const DIST_DIR = path.resolve("dist");
const CHROMIUM_PATH = fs.existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined;

function startFixtureServer(): Promise<{
  readonly url: string;
  readonly close: () => Promise<void>;
}> {
  return new Promise((resolve) => {
    const server = http.createServer((_req, res) => {
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      res.end(
        "<!doctype html><html lang='ja'><body><h1>MojiSnap E2E Fixture</h1><p>テスト本文</p></body></html>",
      );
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

test("MV3 extension loads cleanly, enforces activeTab least-privilege, and initializes offscreen ORT", async () => {
  const fixture = await startFixtureServer();
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "mojisnap-e2e-"));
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
    env: {
      ...process.env,
      XDG_CONFIG_HOME: xdgConfig,
      XDG_CACHE_HOME: xdgCache,
    },
  });

  try {
    let [sw] = context.serviceWorkers();
    if (!sw) {
      sw = await context.waitForEvent("serviceworker", { timeout: 10_000 });
    }
    const match = /^chrome-extension:\/\/([a-z]+)\/background\.js$/u.exec(sw.url());
    expect(match).not.toBeNull();
    const extId = match?.[1] ?? "";

    // Verify offscreen document + bundled ONNX Runtime Web load under strict CSP
    const offscreenPage = await context.newPage();
    await offscreenPage.goto(`chrome-extension://${extId}/offscreen.html`, {
      waitUntil: "domcontentloaded",
    });
    const hasOrt = await offscreenPage.evaluate(() => {
      const ort = (globalThis as unknown as { ort?: { InferenceSession?: { create?: unknown } } })
        .ort;
      return typeof ort?.InferenceSession?.create === "function";
    });
    expect(hasOrt).toBe(true);

    // Verify least-privilege: without user gesture, activeTab blocks unprompted host injection
    const page = await context.newPage();
    await page.goto(fixture.url, { waitUntil: "domcontentloaded" });
    const injectionBlocked = await sw.evaluate(async () => {
      const tabs = await chrome.tabs.query({ active: true });
      const tabId = tabs[tabs.length - 1]?.id;
      if (tabId === undefined) {
        return false;
      }
      try {
        await chrome.scripting.executeScript({ target: { tabId }, files: ["content.js"] });
        return false;
      } catch {
        return true;
      }
    });
    expect(injectionBlocked).toBe(true);

    // Verify built dist/content.js mounts closed Shadow DOM host and handles runtime messages
    await page.evaluate(() => {
      type Listener = (msg: unknown, sender: unknown, sendResponse: (r?: unknown) => void) => void;
      const listeners: Listener[] = [];
      (globalThis as unknown as { mojisnapSend: (m: unknown) => unknown }).mojisnapSend = (
        msg: unknown,
      ) => {
        let reply: unknown;
        for (const fn of listeners) {
          fn(msg, { id: "test-ext" }, (res) => {
            reply = res;
          });
        }
        return reply;
      };
      (globalThis as unknown as { chrome: unknown }).chrome = {
        runtime: {
          id: "test-ext",
          lastError: undefined,
          onMessage: { addListener: (fn: Listener) => listeners.push(fn) },
          sendMessage: () => Promise.resolve({ ok: true }),
        },
        storage: {
          local: {
            get: (_keys: unknown, cb?: (res: Record<string, unknown>) => void) => {
              cb?.({});
              return Promise.resolve({});
            },
            set: () => Promise.resolve(),
          },
          session: {
            get: (_keys: unknown, cb?: (res: Record<string, unknown>) => void) => {
              cb?.({});
              return Promise.resolve({});
            },
          },
          onChanged: { addListener: () => {} },
        },
      };
    });

    await page.addScriptTag({ path: path.join(DIST_DIR, "content.js") });

    // Closed Shadow DOM host is attached and inaccessible from host page JS
    const host = page.locator("#mojisnap-root-host");
    await expect(host).toBeAttached({ timeout: 5_000 });
    const shadowClosed = await host.evaluate((el) => el.shadowRoot === null);
    expect(shadowClosed).toBe(true);

    // Toggle overlay open -> close -> clipboard toggle
    const opened = await page.evaluate(() =>
      (globalThis as unknown as { mojisnapSend: (m: unknown) => unknown }).mojisnapSend({
        type: "ocr:toggle",
      }),
    );
    expect(opened).toEqual({ ok: true, open: true });

    const closed = await page.evaluate(() =>
      (globalThis as unknown as { mojisnapSend: (m: unknown) => unknown }).mojisnapSend({
        type: "ocr:toggle",
      }),
    );
    expect(closed).toEqual({ ok: true, open: false });

    const clipboard = await page.evaluate(() =>
      (globalThis as unknown as { mojisnapSend: (m: unknown) => unknown }).mojisnapSend({
        type: "clipboard:toggle",
      }),
    );
    expect(clipboard).toEqual({ ok: true });
  } finally {
    await context.close();
    await fixture.close();
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});
