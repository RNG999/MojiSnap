import { vanillaExtractPlugin } from "@vanilla-extract/vite-plugin";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [vanillaExtractPlugin()],
  test: {
    include: [
      "src/**/*.test.ts",
      "src/**/*.pbt.ts",
      "src/**/*.fuzz.ts",
      "scripts/lint/**/*.test.mjs",
      "scripts/release/**/*.test.mjs",
    ],
    environment: "node",
  },
});
