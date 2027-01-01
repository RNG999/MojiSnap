import fs from "node:fs";
import { chromium } from "@playwright/test";

const SYSTEM_CHROMIUM = "/usr/bin/chromium";

// A system Chromium stands in only where the one Playwright pins is not installed.
export function chromiumExecutable(): { readonly executablePath?: string } {
  if (fs.existsSync(chromium.executablePath())) {
    return {};
  }
  return fs.existsSync(SYSTEM_CHROMIUM) ? { executablePath: SYSTEM_CHROMIUM } : {};
}
