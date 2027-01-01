// Temporary probe: one launch of Chromium with the extension, timed step by step.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { chromium } from "@playwright/test";

const dist = path.resolve("dist");
const root = fs.mkdtempSync(path.join(os.tmpdir(), "mojisnap-probe-"));
const dirs = ["profile", "cfg", "cache"].map((name) => path.join(root, name));
for (const dir of dirs) fs.mkdirSync(dir, { recursive: true });
const start = Date.now();
const mark = (label) => console.log(`[probe] ${label}: ${Date.now() - start} ms`);

const context = await chromium.launchPersistentContext(dirs[0], {
  headless: false,
  args: [
    "--headless=new",
    "--no-sandbox",
    "--disable-gpu",
    "--disable-crash-reporter",
    `--disable-extensions-except=${dist}`,
    `--load-extension=${dist}`,
  ],
  env: { ...process.env, XDG_CONFIG_HOME: dirs[1], XDG_CACHE_HOME: dirs[2] },
});
mark("launched");
const [worker] = context.serviceWorkers();
if (!worker) await context.waitForEvent("serviceworker", { timeout: 60_000 });
mark("service worker");
const page = await context.newPage();
await page.goto("about:blank");
mark("page");
await context.close();
mark("closed");
