import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { chromium, expect, test, type BrowserContext, type Worker } from "@playwright/test";
import { OCR_FIXTURES } from "./fixtures";

const DIST_DIR = path.resolve("dist");
const CHROMIUM_PATH = fs.existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined;
const PROFILE_ROOT = path.resolve("test-results/ocr-e2e-profile");
const ALLOWED_EXTERNAL_HOSTS = new Set(["raw.githubusercontent.com", "lab.ndl.go.jp"]);

interface OcrReply {
  readonly kind: string;
  readonly text?: string;
  readonly copied?: boolean;
  readonly error?: string;
  readonly thumb?: { readonly kind: string; readonly value?: string };
}

interface ExternalReqRecord {
  readonly url: string;
  readonly method: string;
  readonly hasBody: boolean;
}

function startFixtureServer(): Promise<{
  readonly baseUrl: string;
  readonly close: () => Promise<void>;
}> {
  const byPath = new Map(OCR_FIXTURES.map((c) => [`/${c.id}`, c.html]));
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

async function launchExtensionContext(
  rootDir: string,
  deviceScaleFactor = 1,
): Promise<{ readonly context: BrowserContext; readonly sw: Worker }> {
  const userDataDir = path.join(rootDir, "profile");
  const xdgConfig = path.join(rootDir, "cfg");
  const xdgCache = path.join(rootDir, "cache");
  fs.mkdirSync(userDataDir, { recursive: true });
  fs.mkdirSync(xdgConfig, { recursive: true });
  fs.mkdirSync(xdgCache, { recursive: true });

  const context = await chromium.launchPersistentContext(userDataDir, {
    ...(CHROMIUM_PATH ? { executablePath: CHROMIUM_PATH } : {}),
    headless: false,
    viewport: { width: 800, height: 500 },
    deviceScaleFactor,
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
  return { context, sw };
}

function runOcrViaOffscreen(
  sw: Worker,
  payload: {
    readonly jobId: string;
    readonly dataUrl: string;
    readonly dir: "auto" | "h" | "v";
    readonly dpr: number;
    readonly rect: {
      readonly x: number;
      readonly y: number;
      readonly width: number;
      readonly height: number;
    };
  },
): Promise<OcrReply> {
  return sw.evaluate(
    (p) =>
      chrome.runtime.sendMessage({
        target: "offscreen",
        kind: "ocr:run",
        jobId: p.jobId,
        dataUrl: p.dataUrl,
        rect: p.rect,
        scale: { kind: "dpr", dpr: p.dpr },
        dir: p.dir,
        tabId: 1,
      }),
    payload,
  );
}

function attachNetworkMonitor(context: BrowserContext): readonly ExternalReqRecord[] {
  const externalReqs: ExternalReqRecord[] = [];
  context.on("request", (req) => {
    const url = req.url();
    if (url.startsWith("http://127.0.0.1:") || url.startsWith("chrome-extension://")) {
      return;
    }
    externalReqs.push({ url, method: req.method(), hasBody: Boolean(req.postData()) });
  });
  return externalReqs;
}

function assertCoreAndMetamorphicResults(results: ReadonlyMap<string, OcrReply>): void {
  const textOf = (id: string): string => results.get(id)?.text ?? "";

  const verticalText = textOf("vertical");
  expect(verticalText).toContain("猫");
  expect(verticalText).toContain("名前");
  expect(verticalText.indexOf("猫")).toBeLessThan(verticalText.indexOf("名前"));

  const twoColText = textOf("two-column");
  expect(twoColText).toContain("左段");
  expect(twoColText).toContain("右段");
  expect(twoColText.indexOf("左段")).toBeLessThan(twoColText.indexOf("右段"));

  // Metamorphic MR-1 (Z2 color-inversion invariance): OCR(light) === OCR(dark)
  expect(textOf("dark-theme")).toContain("ダーク");
  expect(textOf("dark-theme")).toBe(textOf("light-theme"));

  const mixedText = textOf("mixed-en-ja");
  expect(mixedText).toContain("MojiSnap");
  expect(mixedText).toContain("日本語");

  expect(textOf("blank-region")).toBe("");
  expect(results.get("blank-region")?.copied).toBe(false);

  const longText = textOf("long-line-cascade");
  expect(longText).toContain("三十文字");
  expect(longText).toContain("確認");

  expect(textOf("tight-crop-fallback")).toContain("猫");
}

test("verifies real NDLOCR-Lite layout, metamorphic invariances (Z2 & DPR), and 2-safety noninterference", async () => {
  test.setTimeout(180_000);
  const fixture = await startFixtureServer();
  const { context, sw } = await launchExtensionContext(PROFILE_ROOT, 1);
  const externalReqs = attachNetworkMonitor(context);

  try {
    const page = await context.newPage();
    const results = new Map<string, OcrReply>();

    for (const c of OCR_FIXTURES.filter((f) => !f.id.startsWith("secret-"))) {
      await page.goto(`${fixture.baseUrl}/${c.id}`, { waitUntil: "load" });
      const png = await page.screenshot({ type: "png" });
      const reply = await runOcrViaOffscreen(sw, {
        jobId: `e2e-${c.id}`,
        dataUrl: `data:image/png;base64,${png.toString("base64")}`,
        dir: c.dir,
        dpr: 1,
        rect: c.rect ?? { x: 0, y: 0, width: 800, height: 500 },
      });
      expect(reply.kind, `${c.id} failed: ${reply.error ?? ""}`).toBe("ok");
      results.set(c.id, reply);
    }

    assertCoreAndMetamorphicResults(results);

    // The reply carries the thumbnail as a Maybe: present with recognised text, absent without.
    const withText = results.get("vertical")?.thumb;
    expect(withText?.kind).toBe("just");
    expect(withText?.value).toMatch(/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/u);
    expect(results.get("blank-region")?.thumb).toEqual({ kind: "nothing" });

    // A request the offscreen page cannot use: a rect without an area is answered with an error,
    // and a message that is not one of the channel (an empty job id) is not answered at all.
    const shot = `data:image/png;base64,${(await page.screenshot({ type: "png" })).toString("base64")}`;
    const noArea = await runOcrViaOffscreen(sw, {
      jobId: "e2e-no-area",
      dataUrl: shot,
      dir: "auto",
      dpr: 1,
      rect: { x: 0, y: 0, width: 0, height: 500 },
    });
    expect(noArea).toEqual({ kind: "error", error: "OCR 入力データが不正です" });
    const noJobId = await runOcrViaOffscreen(sw, {
      jobId: "",
      dataUrl: shot,
      dir: "auto",
      dpr: 1,
      rect: { x: 0, y: 0, width: 800, height: 500 },
    });
    expect(noJobId).toBeUndefined();

    // Hyperproperty (2-safety Noninterference, Clarkson & Schneider 2010 / Pasqua et al. ICSE 2024):
    // After models are cached, running OCR on distinct high-confidentiality inputs A != B must both
    // emit zero external network requests (L(trace_A) = L(trace_B) = empty), and all prior fetches
    // must be body-less GETs to allowlisted asset hosts only.
    for (const req of externalReqs) {
      expect(ALLOWED_EXTERNAL_HOSTS.has(new URL(req.url).hostname)).toBe(true);
      expect(req.method).toBe("GET");
      expect(req.hasBody).toBe(false);
    }

    const beforeAlpha = externalReqs.length;
    await page.goto(`${fixture.baseUrl}/secret-alpha`, { waitUntil: "load" });
    const alphaReply = await runOcrViaOffscreen(sw, {
      jobId: "e2e-secret-alpha",
      dataUrl: `data:image/png;base64,${(await page.screenshot({ type: "png" })).toString("base64")}`,
      dir: "h",
      dpr: 1,
      rect: { x: 0, y: 0, width: 800, height: 500 },
    });
    const reqsAlpha = externalReqs.slice(beforeAlpha);

    const beforeBeta = externalReqs.length;
    await page.goto(`${fixture.baseUrl}/secret-beta`, { waitUntil: "load" });
    const betaReply = await runOcrViaOffscreen(sw, {
      jobId: "e2e-secret-beta",
      dataUrl: `data:image/png;base64,${(await page.screenshot({ type: "png" })).toString("base64")}`,
      dir: "h",
      dpr: 1,
      rect: { x: 0, y: 0, width: 800, height: 500 },
    });
    const reqsBeta = externalReqs.slice(beforeBeta);

    expect(alphaReply.kind).toBe("ok");
    expect(betaReply.kind).toBe("ok");
    expect(alphaReply.text).not.toBe(betaReply.text);
    expect(reqsAlpha).toEqual([]);
    expect(reqsBeta).toEqual([]);

    // Metamorphic MR-2 (DPR scale invariance): capture same page at 2x DPR and pass dpr=2
    const hiDpiContext = await chromium.launchPersistentContext(
      path.join(PROFILE_ROOT, "hidpi-shot"),
      {
        ...(CHROMIUM_PATH ? { executablePath: CHROMIUM_PATH } : {}),
        headless: false,
        viewport: { width: 800, height: 500 },
        deviceScaleFactor: 2,
        args: ["--headless=new", "--no-sandbox", "--disable-gpu", "--disable-crash-reporter"],
      },
    );
    try {
      const hiPage = await hiDpiContext.newPage();
      await hiPage.goto(`${fixture.baseUrl}/dark-theme`, { waitUntil: "load" });
      const hiPng = await hiPage.screenshot({ type: "png" });
      const hiReply = await runOcrViaOffscreen(sw, {
        jobId: "e2e-dpr2",
        dataUrl: `data:image/png;base64,${hiPng.toString("base64")}`,
        dir: "auto",
        dpr: 2,
        rect: { x: 0, y: 0, width: 800, height: 500 },
      });
      expect(hiReply.kind).toBe("ok");
      expect(hiReply.text).toBe(results.get("dark-theme")?.text);
    } finally {
      await hiDpiContext.close();
    }
  } finally {
    await context.close();
    await fixture.close();
  }
});

test("Metamorphic MR-3: lab.ndl.go.jp mirror fallback produces identical OCR output to primary GitHub raw", async () => {
  test.setTimeout(180_000);
  const fixture = await startFixtureServer();
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "mojisnap-ocr-fallback-"));
  const { context, sw } = await launchExtensionContext(tmpRoot, 1);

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

    const page = await context.newPage();
    await page.goto(`${fixture.baseUrl}/dark-theme`, { waitUntil: "load" });
    const dataUrl = `data:image/png;base64,${(await page.screenshot({ type: "png" })).toString("base64")}`;

    const reply = await runOcrViaOffscreen(sw, {
      jobId: "e2e-mirror-fallback",
      dataUrl,
      dir: "auto",
      dpr: 1,
      rect: { x: 0, y: 0, width: 800, height: 500 },
    });

    expect(reply.kind, `mirror fallback failed: ${reply.error ?? ""}`).toBe("ok");
    expect(reply.text).toBe("ダーク背景テスト");
    expect(blockedPrimary.length).toBeGreaterThanOrEqual(2);
    expect(fallbackHits.length).toBeGreaterThanOrEqual(2);
  } finally {
    await context.close();
    await fixture.close();
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});
