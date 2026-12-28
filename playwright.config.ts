import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "src/app/entrypoints",
  testMatch: "**/*.e2e.ts",
  timeout: 30_000,
  retries: 0,
  reporter: "list",
});
