import http from "node:http";
import path from "node:path";
import { chromium, expect, test, type Page } from "@playwright/test";
import { chromiumExecutable } from "./chromium";
import { installContentHarness } from "./harness";

const DIST_DIR = path.resolve("dist");
const STORED = [{ id: "clip-1", text: "recognized", thumb: "", createdAt: 100 }];

function startPageServer(): Promise<{ readonly url: string; readonly close: () => Promise<void> }> {
  return new Promise((resolve) => {
    const server = http.createServer((_req, res) => {
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      res.end("<!doctype html><html lang='ja'><body><p>edit fixture</p></body></html>");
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

function clickInShadow(page: Page, label: string): Promise<boolean> {
  return page.evaluate((ariaLabel) => {
    const shadow = globalThis.mojisnapShadow;
    const button = shadow?.querySelector<HTMLElement>(`button[aria-label="${ariaLabel}"]`);
    button?.click();
    return button !== null && button !== undefined;
  }, label);
}

function previewState(page: Page) {
  return page.evaluate(() => {
    const shadow = globalThis.mojisnapShadow;
    const area = shadow?.querySelector("textarea");
    const hasArea = area !== null && area !== undefined;
    return {
      editing: hasArea,
      focused: hasArea && shadow?.activeElement === area,
      text: shadow?.textContent ?? "",
      panelOpen: shadow?.querySelector('[data-panel="clips"]') !== null,
      previewOpen: Boolean(shadow?.querySelector('button[aria-label="プレビューを閉じる"]')),
    };
  });
}

function sentOfKind(page: Page, kind: string): Promise<readonly unknown[]> {
  return page.evaluate(
    (wanted) =>
      globalThis.mojisnapSentMsgs.filter(
        (m) => typeof m === "object" && m !== null && "kind" in m && m.kind === wanted,
      ),
    kind,
  );
}

test("a clip is edited from its preview by real typing, and brought back as extracted", async () => {
  const fixture = await startPageServer();
  const browser = await chromium.launch({ ...chromiumExecutable(), args: ["--no-sandbox"] });
  try {
    const page = await browser.newPage();
    await page.goto(fixture.url, { waitUntil: "domcontentloaded" });
    await installContentHarness(page, STORED);
    await page.addScriptTag({ path: path.join(DIST_DIR, "content.js") });
    await expect(page.locator("#mojisnap-root-host")).toBeAttached({ timeout: 5_000 });
    await page.evaluate(() => globalThis.mojisnapSend({ kind: "clips:toggle" }));
    const editing = async () => (await previewState(page)).editing;

    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("p");
    await expect.poll(() => clickInShadow(page, "編集"), { timeout: 2_000 }).toBe(true);
    await expect
      .poll(async () => (await previewState(page)).focused, { timeout: 2_000 })
      .toBe(true);

    // The keys the panel reads as shortcuts are typed into the text instead.
    await page.keyboard.press("End");
    await page.keyboard.type(" p s/");
    await page.keyboard.press("Enter");
    await page.keyboard.press("ArrowUp");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.type("2");
    expect(await editing()).toBe(true);

    await page.keyboard.press("Control+Enter");
    await expect.poll(editing, { timeout: 2_000 }).toBe(false);
    expect(await sentOfKind(page, "clips:edit")).toEqual([
      { kind: "clips:edit", id: "clip-1", text: "recognized p s/\n2" },
    ]);
    expect((await previewState(page)).text).toContain("編集済み");

    expect(await clickInShadow(page, "抽出時に戻す")).toBe(true);
    await expect
      .poll(async () => (await previewState(page)).text.includes("編集済み"), { timeout: 2_000 })
      .toBe(false);
    expect(await sentOfKind(page, "clips:revertToExtracted")).toEqual([
      { kind: "clips:revertToExtracted", id: "clip-1" },
    ]);

    // A save made in another tab while this one is typing can be looked at; the draft stays.
    expect(await clickInShadow(page, "編集")).toBe(true);
    await expect.poll(editing, { timeout: 2_000 }).toBe(true);
    await page.keyboard.type("mine");
    expect(await clickInShadow(page, "表示: 最新")).toBe(false);
    await page.evaluate(
      (clips) => globalThis.mojisnapStoreClips(clips),
      [{ ...STORED[0], text: "recognized elsewhere" }],
    );
    await expect.poll(() => clickInShadow(page, "表示: 最新"), { timeout: 2_000 }).toBe(true);
    const latestText = () =>
      page.evaluate(() => globalThis.mojisnapShadow?.textContent?.includes("recognized elsewhere"));
    await expect.poll(latestText, { timeout: 2_000 }).toBe(true);
    // The highlight sits exactly under the chosen label, though the two labels differ in length.
    const highlightOffset = () =>
      page.evaluate(() => {
        const chosen = globalThis.mojisnapShadow?.querySelector('button[aria-label="表示: 最新"]');
        const highlight = chosen?.parentElement?.firstElementChild;
        if (!chosen || !highlight) {
          return Number.NaN;
        }
        const a = chosen.getBoundingClientRect();
        const b = highlight.getBoundingClientRect();
        return Math.abs(a.left - b.left) + Math.abs(a.width - b.width);
      });
    await expect.poll(highlightOffset, { timeout: 2_000 }).toBeLessThan(0.5);
    expect(await clickInShadow(page, "表示: 編集中")).toBe(true);
    const typedText = () =>
      page.evaluate(() => globalThis.mojisnapShadow?.querySelector("textarea")?.value);
    expect(await typedText()).toBe("minerecognized");
    await page.keyboard.press("Escape");
    await expect.poll(editing, { timeout: 2_000 }).toBe(false);

    // Escape gives the draft up, then closes the preview, and only then the panel.
    expect(await clickInShadow(page, "編集")).toBe(true);
    await expect.poll(editing, { timeout: 2_000 }).toBe(true);
    await page.keyboard.type("x");
    await page.keyboard.press("Escape");
    await expect.poll(editing, { timeout: 2_000 }).toBe(false);
    expect(await sentOfKind(page, "clips:edit")).toHaveLength(1);
    expect((await previewState(page)).previewOpen).toBe(true);
    await page.keyboard.press("Escape");
    expect((await previewState(page)).panelOpen).toBe(true);
    expect((await previewState(page)).previewOpen).toBe(false);
  } finally {
    await browser.close();
    await fixture.close();
  }
});
