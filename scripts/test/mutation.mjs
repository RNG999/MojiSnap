import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(scriptDir, "../..");
const baseRef = process.argv[2] ?? "origin/main";

function collectChangedSourceFiles() {
  const diffOut = execFileSync("git", ["diff", "--name-only", "--diff-filter=ACMR", baseRef], {
    cwd: rootDir,
    encoding: "utf8",
  });
  const untrackedOut = execFileSync("git", ["ls-files", "--others", "--exclude-standard"], {
    cwd: rootDir,
    encoding: "utf8",
  });
  const candidates = new Set([
    ...diffOut.split("\n").map((s) => s.trim()),
    ...untrackedOut.split("\n").map((s) => s.trim()),
  ]);

  return [...candidates].filter(
    (file) =>
      file.startsWith("src/") &&
      /\.(ts|tsx)$/u.test(file) &&
      !file.endsWith(".css.ts") &&
      !file.endsWith(".test.ts") &&
      !file.endsWith(".test.tsx") &&
      !file.endsWith(".pbt.ts") &&
      !file.endsWith(".fuzz.ts") &&
      !file.endsWith(".e2e.ts") &&
      !/\/index\.tsx?$/u.test(file) &&
      fs.existsSync(path.join(rootDir, file)),
  );
}

const files = collectChangedSourceFiles();
if (files.length === 0) {
  console.log(`[mutation:diff] No changed source files under src/ compared to ${baseRef}.`);
  process.exit(0);
}

console.log(`[mutation:diff] Mutating ${files.length} changed file(s): ${files.join(", ")}`);
execFileSync(
  path.join(rootDir, "node_modules/.bin/stryker"),
  ["run", "--mutate", files.join(",")],
  { cwd: rootDir, stdio: "inherit" },
);
