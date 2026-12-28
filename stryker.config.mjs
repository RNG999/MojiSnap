/**
 * Google の Mutation Testing 研究（Petrovic & Ivankovic, ICSE-SEIP 2018 / IEEE TSE 2021）に基づき、
 * 対象は静的ホワイトリストではなく src/ 全体（スタイル定義・テスト・バレルを除く）とし、
 * 実運用では incremental / --since による差分ベース実行で 10 分以内（通常数秒〜数十秒）に収める。
 * @type {import('@stryker-mutator/api/core').PartialStrykerOptions}
 */
export default {
  packageManager: "pnpm",
  plugins: ["@stryker-mutator/vitest-runner"],
  testRunner: "vitest",
  coverageAnalysis: "perTest",
  incremental: true,
  incrementalFile: ".stryker-tmp/incremental.json",
  concurrency: 4,
  mutate: [
    "src/**/*.{ts,tsx}",
    "!src/**/*.css.ts",
    "!src/**/*.test.{ts,tsx}",
    "!src/**/*.pbt.ts",
    "!src/**/*.fuzz.ts",
    "!src/**/*.e2e.ts",
    "!src/**/index.{ts,tsx}",
  ],
  reporters: ["progress", "clear-text"],
  thresholds: { high: 80, low: 60, break: null },
};
