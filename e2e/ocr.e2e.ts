import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { chromium, expect, test } from "@playwright/test";

const DIST_DIR = path.resolve("dist");
const CHROMIUM_PATH = fs.existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined;
const PROFILE_ROOT = path.resolve("test-results/ocr-e2e-profile");

interface FixtureCase {
  readonly id: string;
  readonly dir: "auto" | "h" | "v";
  readonly rect?: {
    readonly x: number;
    readonly y: number;
    readonly width: number;
    readonly height: number;
  };
  readonly html: string;
}

interface OcrReply {
  readonly kind: string;
  readonly text?: string;
  readonly copied?: boolean;
  readonly error?: string;
}

const CASES: readonly FixtureCase[] = [
  {
    id: "vertical",
    dir: "v",
    html: `<!doctype html><html lang="ja"><body style="margin:0;padding:48px;background:#fff;color:#111;font-family:sans-serif;">
      <div style="writing-mode:vertical-rl;font-size:32px;line-height:2;height:360px;">
        <p style="margin:0 0 0 40px;">吾輩は猫である</p>
        <p style="margin:0;">名前はまだ無い</p>
      </div>
    </body></html>`,
  },
  {
    id: "two-column",
    dir: "h",
    html: `<!doctype html><html lang="ja"><body style="margin:0;padding:48px;background:#fff;color:#111;font-family:sans-serif;font-size:28px;line-height:1.8;">
      <div style="display:flex;gap:120px;">
        <div style="width:260px;"><p style="margin:0 0 16px;">左段の一行目</p><p style="margin:0;">左段の二行目</p></div>
        <div style="width:260px;"><p style="margin:0 0 16px;">右段の一行目</p><p style="margin:0;">右段の二行目</p></div>
      </div>
    </body></html>`,
  },
  {
    id: "dark-theme",
    dir: "auto",
    html: `<!doctype html><html lang="ja"><body style="margin:0;padding:64px;background:#111111;color:#f5f5f5;font-family:sans-serif;font-size:32px;line-height:1.8;">
      <p style="margin:0;">ダーク背景テスト</p>
    </body></html>`,
  },
  {
    id: "mixed-en-ja",
    dir: "h",
    html: `<!doctype html><html lang="ja"><body style="margin:0;padding:64px;background:#fff;color:#111;font-family:sans-serif;font-size:30px;line-height:1.8;">
      <p style="margin:0;">MojiSnap Local OCR</p>
      <p style="margin:12px 0 0;">日本語テスト</p>
    </body></html>`,
  },
  {
    id: "blank-region",
    dir: "auto",
    html: `<!doctype html><html lang="ja"><body style="margin:0;background:#ffffff;width:800px;height:500px;"></body></html>`,
  },
  {
    id: "long-line-cascade",
    dir: "h",
    html: `<!doctype html><html lang="ja"><body style="margin:0;padding:40px 24px;background:#fff;color:#111;font-family:sans-serif;font-size:20px;white-space:nowrap;">
      <p style="margin:0;">これは三十文字を超える長い一行の認識テストであり昇格を確認します</p>
    </body></html>`,
  },
  {
    id: "tight-crop-fallback",
    dir: "h",
    rect: { x: 40, y: 40, width: 120, height: 64 },
    html: `<!doctype html><html lang="ja"><body style="margin:0;padding:48px;background:#fff;color:#111;font-family:sans-serif;font-size:36px;line-height:1;">
      <span>猫</span>
    </body></html>`,
  },
];

function startFixtureServer(): Promise<{
  readonly baseUrl: string;
  readonly close: () => Promise<void>;
}> {
  const byPath = new Map(CASES.map((c) => [`/${c.id}`, c.html]));
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const html = byPath.get(req.url ?? "") ?? "<!doctype html><body>not found</body>";
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      res.end(html);
    });
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      const port = typeof addr === "object" && addr ? addr.port : 0;
      resolve({
        baseUrl: `http://127.0.0.1:${port}`,
        close: () => new Promise<void>((done) => server.close(() => done())),
      });
    });
  });
}

function assertOcrResults(results: ReadonlyMap<string, OcrReply>): void {
  const verticalText = results.get("vertical")?.text ?? "";
  expect(verticalText).toContain("猫");
  expect(verticalText).toContain("名前");
  expect(verticalText.indexOf("猫")).toBeLessThan(verticalText.indexOf("名前"));

  const twoColText = results.get("two-column")?.text ?? "";
  expect(twoColText).toContain("左段");
  expect(twoColText).toContain("右段");
  expect(twoColText.indexOf("左段")).toBeLessThan(twoColText.indexOf("右段"));

  const darkText = results.get("dark-theme")?.text ?? "";
  expect(darkText).toContain("ダーク");
  expect(darkText).toContain("テスト");

  const mixedText = results.get("mixed-en-ja")?.text ?? "";
  expect(mixedText).toContain("MojiSnap");
  expect(mixedText).toContain("日本語");

  expect(results.get("blank-region")?.text).toBe("");
  expect(results.get("blank-region")?.copied).toBe(false);

  const longText = results.get("long-line-cascade")?.text ?? "";
  expect(longText).toContain("三十文字");
  expect(longText).toContain("確認");

  expect(results.get("tight-crop-fallback")?.text ?? "").toContain("猫");
}

test("runs real NDLOCR-Lite pipeline end-to-end including layout and fallback cases", async () => {
  test.setTimeout(180_000);
  const fixture = await startFixtureServer();
  const userDataDir = path.join(PROFILE_ROOT, "profile");
  const xdgConfig = path.join(PROFILE_ROOT, "cfg");
  const xdgCache = path.join(PROFILE_ROOT, "cache");
  fs.mkdirSync(userDataDir, { recursive: true });
  fs.mkdirSync(xdgConfig, { recursive: true });
  fs.mkdirSync(xdgCache, { recursive: true });

  const context = await chromium.launchPersistentContext(userDataDir, {
    ...(CHROMIUM_PATH ? { executablePath: CHROMIUM_PATH } : {}),
    headless: false,
    viewport: { width: 800, height: 500 },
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
    let [sw] = context.serviceWorkers();
    if (!sw) {
      sw = await context.waitForEvent("serviceworker", { timeout: 10_000 });
    }
    const extId = /^chrome-extension:\/\/([a-z]+)\/background\.js$/u.exec(sw.url())?.[1] ?? "";
    expect(extId).not.toBe("");

    const offscreenPage = await context.newPage();
    await offscreenPage.goto(`chrome-extension://${extId}/offscreen.html`, {
      waitUntil: "domcontentloaded",
    });

    const page = await context.newPage();
    const results = new Map<string, OcrReply>();

    for (const c of CASES) {
      await page.goto(`${fixture.baseUrl}/${c.id}`, { waitUntil: "load" });
      const png = await page.screenshot({ type: "png" });
      const dataUrl = `data:image/png;base64,${png.toString("base64")}`;

      const reply = await sw.evaluate<
        OcrReply,
        {
          readonly jobId: string;
          readonly dataUrl: string;
          readonly dir: "auto" | "h" | "v";
          readonly rect: {
            readonly x: number;
            readonly y: number;
            readonly width: number;
            readonly height: number;
          };
        }
      >(
        (payload) =>
          chrome.runtime.sendMessage({
            target: "offscreen",
            type: "ocr:run",
            jobId: payload.jobId,
            dataUrl: payload.dataUrl,
            rect: payload.rect,
            dpr: 1,
            dir: payload.dir,
            tabId: 1,
          }),
        {
          jobId: `e2e-${c.id}`,
          dataUrl,
          dir: c.dir,
          rect: c.rect ?? { x: 0, y: 0, width: 800, height: 500 },
        },
      );

      expect(reply.kind, `${c.id} failed: ${reply.error ?? ""}`).toBe("ok");
      results.set(c.id, reply);
    }

    assertOcrResults(results);
  } finally {
    await context.close();
    await fixture.close();
  }
});

test("falls back to lab.ndl.go.jp mirror when GitHub raw ONNX download fails", async () => {
  test.setTimeout(180_000);
  const fixture = await startFixtureServer();
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "mojisnap-ocr-fallback-"));
  const userDataDir = path.join(tmpRoot, "profile");
  const xdgConfig = path.join(tmpRoot, "cfg");
  const xdgCache = path.join(tmpRoot, "cache");
  fs.mkdirSync(userDataDir, { recursive: true });
  fs.mkdirSync(xdgConfig, { recursive: true });
  fs.mkdirSync(xdgCache, { recursive: true });

  const context = await chromium.launchPersistentContext(userDataDir, {
    ...(CHROMIUM_PATH ? { executablePath: CHROMIUM_PATH } : {}),
    headless: false,
    viewport: { width: 800, height: 500 },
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
    const blockedPrimary: string[] = [];
    const fallbackHits: string[] = [];

    await context.route("https://raw.githubusercontent.com/**/model/*.onnx", (route) => {
      blockedPrimary.push(route.request().url());
      return route.abort("failed");
    });
    await context.route("https://lab.ndl.go.jp/dataset/ndlocr-lite/onnx/v2/*.onnx", (route) => {
      fallbackHits.push(route.request().url());
      return route.continue();
    });

    let [sw] = context.serviceWorkers();
    if (!sw) {
      sw = await context.waitForEvent("serviceworker", { timeout: 10_000 });
    }
    const extId = /^chrome-extension:\/\/([a-z]+)\/background\.js$/u.exec(sw.url())?.[1] ?? "";
    expect(extId).not.toBe("");

    const offscreenPage = await context.newPage();
    await offscreenPage.goto(`chrome-extension://${extId}/offscreen.html`, {
      waitUntil: "domcontentloaded",
    });

    const page = await context.newPage();
    await page.goto(`${fixture.baseUrl}/dark-theme`, { waitUntil: "load" });
    const png = await page.screenshot({ type: "png" });
    const dataUrl = `data:image/png;base64,${png.toString("base64")}`;

    const reply = await sw.evaluate<OcrReply, { readonly dataUrl: string }>(
      (payload) =>
        chrome.runtime.sendMessage({
          target: "offscreen",
          type: "ocr:run",
          jobId: "e2e-mirror-fallback",
          dataUrl: payload.dataUrl,
          rect: { x: 0, y: 0, width: 800, height: 500 },
          dpr: 1,
          dir: "auto",
          tabId: 1,
        }),
      { dataUrl },
    );

    expect(reply.kind, `mirror fallback failed: ${reply.error ?? ""}`).toBe("ok");
    expect(reply.text ?? "").toContain("ダーク");
    expect(blockedPrimary.length).toBeGreaterThanOrEqual(2);
    expect(fallbackHits.length).toBeGreaterThanOrEqual(2);
  } finally {
    await context.close();
    await fixture.close();
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});
