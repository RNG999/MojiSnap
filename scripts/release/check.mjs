import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(scriptDir, "../..");
const distDir = path.join(rootDir, "dist");

const ALLOWED_PERMISSIONS = new Set([
  "activeTab",
  "clipboardWrite",
  "offscreen",
  "scripting",
  "storage",
]);

const REQUIRED_FILES = [
  "manifest.json",
  "offscreen.html",
  "background.js",
  "content.js",
  "offscreen.js",
  "icons/icon16.png",
  "icons/icon32.png",
  "icons/icon48.png",
  "icons/icon128.png",
  "vendor/ort/ort.min.js",
  "vendor/ort/ort-wasm-simd-threaded.wasm",
];

const FORBIDDEN_FILE_RE = /\.(?:map|ts|tsx|test\.js|pbt\.js|fuzz\.js)$/u;

function walk(dir, acc = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(full, acc);
    } else {
      acc.push(path.relative(distDir, full));
    }
  }
  return acc;
}

function checkBundleFiles(files, errors) {
  const fileSet = new Set(files);
  for (const req of REQUIRED_FILES) {
    if (!fileSet.has(req)) {
      errors.push(`Missing required bundle file: ${req}`);
    }
  }
  for (const rel of files) {
    if (FORBIDDEN_FILE_RE.test(rel)) {
      errors.push(`Forbidden artifact found in dist/: ${rel}`);
    }
  }
}

function checkManifest(errors) {
  const pkg = JSON.parse(fs.readFileSync(path.join(rootDir, "package.json"), "utf8"));
  const manifest = JSON.parse(fs.readFileSync(path.join(distDir, "manifest.json"), "utf8"));
  if (manifest.manifest_version !== 3) {
    errors.push(`manifest_version must be 3 (got ${manifest.manifest_version})`);
  }
  if (manifest.version !== pkg.version) {
    errors.push(
      `Version mismatch: manifest.json=${manifest.version} vs package.json=${pkg.version}`,
    );
  }
  if (manifest.host_permissions && manifest.host_permissions.length > 0) {
    errors.push("host_permissions must be absent for activeTab least-privilege");
  }
  for (const perm of manifest.permissions ?? []) {
    if (!ALLOWED_PERMISSIONS.has(perm)) {
      errors.push(`Unexpected Chrome permission in manifest.json: ${perm}`);
    }
  }
  return manifest.version;
}

function main() {
  if (!fs.existsSync(distDir)) {
    console.error("[check:release] dist/ does not exist. Run `pnpm run build` first.");
    process.exit(1);
  }
  const errors = [];
  const files = walk(distDir);
  checkBundleFiles(files, errors);
  const version = checkManifest(errors);

  const contentJs = fs.readFileSync(path.join(distDir, "content.js"), "utf8");
  if (contentJs.includes("__MOJISNAP_INLINE_CSS__")) {
    errors.push("Unreplaced __MOJISNAP_INLINE_CSS__ placeholder found in dist/content.js");
  }
  if (errors.length > 0) {
    console.error("[check:release] Release bundle verification failed:");
    for (const msg of errors) {
      console.error(`  - ${msg}`);
    }
    process.exit(1);
  }
  const totalBytes = files.reduce((sum, rel) => sum + fs.statSync(path.join(distDir, rel)).size, 0);
  console.log(
    `[check:release] OK (${files.length} files, ${(totalBytes / 1024 / 1024).toFixed(2)} MiB, version ${version})`,
  );
}

main();
