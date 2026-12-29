import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(scriptDir, "../..");
const distDir = path.join(rootDir, "dist");

function main() {
  const pkg = JSON.parse(fs.readFileSync(path.join(rootDir, "package.json"), "utf8"));
  const zipName = `mojisnap-${pkg.version}.zip`;
  const zipPath = path.join(rootDir, zipName);

  execFileSync(process.execPath, [path.join(rootDir, "scripts/build.mjs")], {
    cwd: rootDir,
    stdio: "inherit",
  });
  execFileSync(process.execPath, [path.join(rootDir, "scripts/release/check.mjs")], {
    cwd: rootDir,
    stdio: "inherit",
  });

  fs.rmSync(zipPath, { force: true });
  execFileSync("zip", ["-r", "-9", zipPath, "."], {
    cwd: distDir,
    stdio: "inherit",
  });

  const sizeMiB = (fs.statSync(zipPath).size / 1024 / 1024).toFixed(2);
  console.log(`[release:zip] Created ${zipName} (${sizeMiB} MiB)`);
}

main();
