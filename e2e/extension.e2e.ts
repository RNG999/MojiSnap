import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { chromium, expect, test } from "@playwright/test";
import { chromiumExecutable } from "./chromium";

const DIST_DIR = path.resolve("dist");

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
    ...chromiumExecutable(),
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
      const g = globalThis;
      return typeof g.ort?.InferenceSession?.create === "function";
    });
    expect(hasOrt).toBe(true);

    // A capture or a run that cannot be taken is answered with an error, over the real runtime
    const scale = { kind: "viewport", size: { width: 800, height: 600 } };
    const refusedCapture = await offscreenPage.evaluate(
      (capture) => chrome.runtime.sendMessage(capture),
      {
        kind: "ocr:capture",
        jobId: "e2e-refused-capture",
        rect: { x: 0, y: 0, width: 0, height: 10 },
        scale,
        writingMode: "auto",
      },
    );
    expect(refusedCapture).toEqual({ kind: "error", error: "選択範囲が不正です" });
    const refusedRun = await sw.evaluate((run) => chrome.runtime.sendMessage(run), {
      target: "offscreen",
      kind: "ocr:run",
      jobId: "e2e-refused-run",
      dataUrl: "data:image/jpeg;base64,AA==",
      rect: { x: 0, y: 0, width: 10, height: 10 },
      scale,
      writingMode: "auto",
      tabId: 1,
    });
    expect(refusedRun).toEqual({ kind: "error", error: "OCR 入力データが不正です" });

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
      const g = globalThis;
      const origAttachShadow = Element.prototype.attachShadow;
      Element.prototype.attachShadow = function (init: ShadowRootInit): ShadowRoot {
        const root = origAttachShadow.call(this, init);
        if (this.id === "mojisnap-root-host") {
          g.mojisnapShadow = root;
        }
        return root;
      };

      type Listener = (msg: unknown, sender: unknown, sendResponse: (r?: unknown) => void) => void;
      const listeners: Listener[] = [];
      g.mojisnapSentMsgs = [];
      g.mojisnapSend = (msg: unknown) => {
        let reply: unknown;
        for (const fn of listeners) {
          fn(msg, { id: "test-ext" }, (res) => {
            reply = res;
          });
        }
        return reply;
      };
      const seedClips = [
        { id: "clip-e2e-1", text: "サンプル1", thumb: "", createdAt: Date.now() - 1000 },
        { id: "clip-e2e-2", text: "サンプル2", thumb: "", createdAt: Date.now() },
      ];
      Reflect.set(g, "chrome", {
        runtime: {
          id: "test-ext",
          lastError: undefined,
          onMessage: { addListener: (fn: Listener) => listeners.push(fn) },
          sendMessage: (msg: { readonly kind?: string }) => {
            g.mojisnapSentMsgs.push(msg);
            return msg?.kind === "ocr:capture"
              ? new Promise(() => {})
              : Promise.resolve({ ok: true });
          },
        },
        storage: {
          local: {
            get: (_keys: unknown, cb?: (res: Record<string, unknown>) => void) => {
              const data = { mojisnap_history: seedClips };
              cb?.(data);
              return Promise.resolve(data);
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
      });
    });

    await page.addScriptTag({ path: path.join(DIST_DIR, "content.js") });

    // Closed Shadow DOM host is attached and inaccessible from host page JS
    const host = page.locator("#mojisnap-root-host");
    await expect(host).toBeAttached({ timeout: 5_000 });
    const shadowClosed = await host.evaluate((el) => el.shadowRoot === null);
    expect(shadowClosed).toBe(true);

    const sendMsg = (msg: unknown) => page.evaluate((m) => globalThis.mojisnapSend(m), msg);

    expect(await sendMsg({ kind: "overlay:toggle" })).toEqual({ ok: true, open: true });
    await page.mouse.move(100, 100);
    await page.mouse.down();
    await page.mouse.move(220, 220);
    await page.mouse.up();
    await page.waitForTimeout(120);

    // Re-open overlay while OCR progress toast ("OCRを準備中...") is active
    expect(await sendMsg({ kind: "overlay:toggle" })).toEqual({ ok: true, open: true });
    await page.waitForTimeout(260);

    // Invariant 1: Toast never overlaps closed dock pill (CSS Anchor Positioning)
    const pillInvariant = await page.evaluate(() => {
      const shadow = globalThis.mojisnapShadow;
      const pill = shadow?.querySelector('button[aria-label="終了"]')?.parentElement;
      const toast = Array.from(shadow?.querySelectorAll("span") ?? []).find(
        (el) => el.textContent === "OCRを準備中...",
      )?.parentElement;
      if (!pill || !toast) {
        return { ok: false, gap: -999 };
      }
      const gap = pill.getBoundingClientRect().top - toast.getBoundingClientRect().bottom;
      return { ok: gap >= 8, gap };
    });
    expect(pillInvariant.ok, `pill-toast gap was ${pillInvariant.gap}px`).toBe(true);

    // Invariant 2: Mode panel shifts Toast above panel & segThumb aligns with active button
    await page.evaluate(() => {
      const shadow = globalThis.mojisnapShadow;
      shadow?.querySelector<HTMLButtonElement>('button[title="読み取りモードを切替 (V)"]')?.click();
    });
    await page.waitForTimeout(260);

    const panelInvariant = await page.evaluate(() => {
      const shadow = globalThis.mojisnapShadow;
      const autoBtn = Array.from(shadow?.querySelectorAll("button") ?? []).find(
        (el) => el.textContent === "自動",
      );
      const seg = autoBtn?.parentElement;
      const panel = seg?.parentElement;
      const thumb = seg?.firstElementChild;
      const toast = Array.from(shadow?.querySelectorAll("span") ?? []).find(
        (el) => el.textContent === "OCRを準備中...",
      )?.parentElement;
      if (!autoBtn || !panel || !thumb || !toast) {
        return { toastAbovePanel: false, thumbAligned: false };
      }
      const pRect = panel.getBoundingClientRect();
      const tRect = toast.getBoundingClientRect();
      const bRect = autoBtn.getBoundingClientRect();
      const thRect = thumb.getBoundingClientRect();
      return {
        toastAbovePanel: tRect.bottom <= pRect.top - 8,
        thumbAligned:
          Math.abs(thRect.left - bRect.left) <= 1 && Math.abs(thRect.width - bRect.width) <= 1,
      };
    });
    expect(panelInvariant.toastAbovePanel).toBe(true);
    expect(panelInvariant.thumbAligned).toBe(true);

    expect(await sendMsg({ kind: "overlay:toggle" })).toEqual({ ok: true, open: false });
    expect(await sendMsg({ kind: "clips:toggle" })).toEqual({ ok: true });

    // Invariant 3: ClipPanel panel transitions to opacity 1 (polled: the transition's end depends on load)
    const isClipPanelVisible = () =>
      page.evaluate(() => {
        const shadow = globalThis.mojisnapShadow;
        const panel = shadow?.querySelector<HTMLElement>('[data-panel="clips"]');
        return Boolean(panel && getComputedStyle(panel).opacity === "1");
      });
    await expect.poll(isClipPanelVisible, { timeout: 3_000 }).toBe(true);

    // Invariant 3b: a clip is edited from its preview by real typing, and brought back as extracted
    const clickInShadow = (label: string) =>
      page.evaluate((ariaLabel) => {
        const shadow = globalThis.mojisnapShadow;
        const button = shadow?.querySelector<HTMLElement>(`button[aria-label="${ariaLabel}"]`);
        button?.click();
        return button !== null && button !== undefined;
      }, label);
    const previewState = () =>
      page.evaluate(() => {
        const shadow = globalThis.mojisnapShadow;
        const area = shadow?.querySelector("textarea");
        return {
          editing: area !== null && area !== undefined,
          focused: area !== null && area !== undefined && shadow?.activeElement === area,
          text: shadow?.textContent ?? "",
        };
      });
    const sentOfKind = (kind: string) =>
      page.evaluate(
        (wanted) =>
          globalThis.mojisnapSentMsgs.filter(
            (m) => typeof m === "object" && m !== null && "kind" in m && m.kind === wanted,
          ),
        kind,
      );
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("p");
    await expect.poll(() => clickInShadow("編集"), { timeout: 2_000 }).toBe(true);
    await expect.poll(async () => (await previewState()).focused, { timeout: 2_000 }).toBe(true);
    await page.keyboard.press("End");
    await page.keyboard.type(" p s/");
    await page.keyboard.press("Enter");
    await page.keyboard.type("2");
    expect((await previewState()).editing).toBe(true);
    await page.keyboard.press("Control+Enter");
    await expect.poll(async () => (await previewState()).editing, { timeout: 2_000 }).toBe(false);
    const edits = await sentOfKind("clips:edit");
    expect(edits).toHaveLength(1);
    expect(edits[0]).toMatchObject({ text: expect.stringMatching(/^サンプル[12] p s\/\n2$/) });
    expect((await previewState()).text).toContain("編集済み");
    expect(await clickInShadow("抽出時に戻す")).toBe(true);
    await expect
      .poll(async () => (await previewState()).text.includes("編集済み"), { timeout: 2_000 })
      .toBe(false);
    expect(await sentOfKind("clips:revertToExtracted")).toHaveLength(1);
    expect(await clickInShadow("編集")).toBe(true);
    await expect.poll(async () => (await previewState()).editing, { timeout: 2_000 }).toBe(true);
    await page.keyboard.press("Escape");
    await expect.poll(async () => (await previewState()).editing, { timeout: 2_000 }).toBe(false);
    expect(await sentOfKind("clips:edit")).toHaveLength(1);
    await page.keyboard.press("Escape");
    expect(await isClipPanelVisible()).toBe(true);

    // Invariant 4: Keyboard Space selects a clip card (revealing batch footer & sepThumb), and Escape closes the panel
    const selectedByKeyboard = await page.evaluate(() => {
      const shadow = globalThis.mojisnapShadow;
      const card = shadow?.querySelector<HTMLElement>('[role="button"][tabindex="0"]');
      if (!card) {
        return false;
      }
      card.focus();
      card.dispatchEvent(new KeyboardEvent("keydown", { key: " ", bubbles: true }));
      return true;
    });
    expect(selectedByKeyboard).toBe(true);
    await page.waitForTimeout(100);
    const batchFooterState = await page.evaluate(() => {
      const shadow = globalThis.mojisnapShadow;
      const hasBatchButton = Array.from(shadow?.querySelectorAll("button") ?? []).some((el) =>
        (el.textContent ?? "").includes("まとめてコピー"),
      );
      const blankBtn = Array.from(shadow?.querySelectorAll("button") ?? []).find(
        (el) => el.textContent === "空行",
      );
      const thumb = blankBtn?.parentElement?.firstElementChild;
      if (!blankBtn || !thumb) {
        return { hasBatchButton, thumbAligned: false };
      }
      const bRect = blankBtn.getBoundingClientRect();
      const thRect = thumb.getBoundingClientRect();
      return {
        hasBatchButton,
        thumbAligned:
          Math.abs(thRect.left - bRect.left) <= 1 && Math.abs(thRect.width - bRect.width) <= 1,
      };
    });
    expect(batchFooterState.hasBatchButton).toBe(true);
    expect(batchFooterState.thumbAligned).toBe(true);

    await page.keyboard.press("Escape");
    await page.waitForTimeout(160);
    const clipPanelClosed = await page.evaluate(() => {
      const shadow = globalThis.mojisnapShadow;
      return shadow?.querySelector('[data-panel="clips"]') === null;
    });
    expect(clipPanelClosed).toBe(true);

    // Invariant 5: Escape while panel is closed cancels the active in-flight OCR job
    await page.keyboard.press("Escape");
    await page.waitForTimeout(120);
    const cancelSent = await page.evaluate(() => {
      const msgs = globalThis.mojisnapSentMsgs;
      return msgs.some(
        (m) => typeof m === "object" && m !== null && "kind" in m && m.kind === "ocr:cancel",
      );
    });
    expect(cancelSent).toBe(true);
  } finally {
    await context.close();
    await fixture.close();
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});
