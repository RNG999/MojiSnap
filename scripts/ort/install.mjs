import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot =
  process.env.MISE_CONFIG_ROOT ||
  process.env.MISE_PROJECT_ROOT ||
  path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const installPath = process.env.MISE_TOOL_INSTALL_PATH;

if (!installPath) {
  console.error("MISE_TOOL_INSTALL_PATH is not set. Run via `mise install`.");
  process.exit(1);
}

function findPackageJson(baseDir, pkgName, maxDepth = 4) {
  const direct = [
    path.join(baseDir, "lib", "node_modules", pkgName, "package.json"),
    path.join(baseDir, "node_modules", pkgName, "package.json"),
  ];
  for (const p of direct) {
    if (fs.existsSync(p)) return p;
  }

  const queue = [{ dir: baseDir, depth: 0 }];
  while (queue.length > 0) {
    const { dir, depth } = queue.shift();
    if (depth > maxDepth) continue;
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const ent of entries) {
      const full = path.join(dir, ent.name);
      if (ent.name === pkgName && (ent.isDirectory() || ent.isSymbolicLink())) {
        const pkg = path.join(full, "package.json");
        if (fs.existsSync(pkg)) return pkg;
      } else if (ent.isDirectory() && depth < maxDepth) {
        queue.push({ dir: full, depth: depth + 1 });
      }
    }
  }
  return null;
}

const ortPkgPath = findPackageJson(installPath, "onnxruntime-web");
if (!ortPkgPath) {
  console.error(`onnxruntime-web not found under ${installPath}`);
  process.exit(1);
}

const ortDir = path.dirname(ortPkgPath);
const distDir = path.join(ortDir, "dist");
const outDir = path.join(projectRoot, "vendor", "ort");

fs.mkdirSync(outDir, { recursive: true });

// MV3 オフスクリーン実行に必要な JS / WASM（SIMD + WebGPU 非依存の安定セット）のみコピー
const distEntries = fs.readdirSync(distDir);
const copied = [];

for (const name of distEntries) {
  const isMainBundle = name === "ort.min.js" || name === "ort.wasm.min.js";
  const isWasmAsset =
    /^ort-wasm-simd-threaded(\.jsep)?\.(wasm|mjs)$/.test(name);
  if (isMainBundle || isWasmAsset) {
    fs.copyFileSync(path.join(distDir, name), path.join(outDir, name));
    copied.push(name);
  }
}

for (const licenseName of ["LICENSE", "LICENSE.txt"]) {
  const src = path.join(ortDir, licenseName);
  if (fs.existsSync(src)) {
    fs.copyFileSync(src, path.join(outDir, "LICENSE"));
    copied.push("LICENSE");
    break;
  }
}

const version = JSON.parse(fs.readFileSync(ortPkgPath, "utf8")).version;
console.log(
  `Installed vendor/ort (onnxruntime-web@${version}): ${copied.join(", ")}`
);
