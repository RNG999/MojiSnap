import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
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

const tessPkgPath = findPackageJson(installPath, "tesseract.js");
if (!tessPkgPath) {
  console.error(`tesseract.js not found under ${installPath}`);
  process.exit(1);
}

const tessDir = path.dirname(tessPkgPath);
let corePkgPath = null;
try {
  const tessRequire = createRequire(tessPkgPath);
  corePkgPath = tessRequire.resolve("tesseract.js-core/package.json");
} catch {
  corePkgPath = findPackageJson(installPath, "tesseract.js-core");
}
if (!corePkgPath) {
  console.error(`tesseract.js-core not found under ${installPath}`);
  process.exit(1);
}
const coreDir = path.dirname(corePkgPath);

const outDir = path.join(projectRoot, "vendor", "tesseract");
const files = [
  [path.join(tessDir, "dist", "tesseract.min.js"), "tesseract.min.js"],
  [
    path.join(tessDir, "dist", "tesseract.min.js.LICENSE.txt"),
    "tesseract.min.js.LICENSE.txt",
  ],
  [path.join(tessDir, "dist", "worker.min.js"), "worker.min.js"],
  [
    path.join(tessDir, "dist", "worker.min.js.LICENSE.txt"),
    "worker.min.js.LICENSE.txt",
  ],
  [
    path.join(coreDir, "tesseract-core-simd-lstm.wasm.js"),
    "tesseract-core-simd-lstm.wasm.js",
  ],
  [path.join(coreDir, "LICENSE"), "tesseract-core.LICENSE"],
];

fs.mkdirSync(outDir, { recursive: true });
for (const [src, destName] of files) {
  fs.copyFileSync(src, path.join(outDir, destName));
}

const tessVersion = JSON.parse(fs.readFileSync(tessPkgPath, "utf8")).version;
const coreVersion = JSON.parse(fs.readFileSync(corePkgPath, "utf8")).version;

console.log(
  `Installed vendor/tesseract (tesseract.js@${tessVersion}, tesseract.js-core@${coreVersion})`
);
