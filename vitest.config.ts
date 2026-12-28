import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["src/**/*.test.ts", "src/**/*.pbt.ts", "src/**/*.fuzz.ts"],
    environment: "node",
  },
});
