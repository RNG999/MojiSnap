import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const rootDir = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  ".."
);
const outDir = path.join(rootDir, "vendor", "tesseract");

const rootRequire = createRequire(path.join(rootDir, "package.json"));
const tessPkgPath = rootRequire.resolve("tesseract.js/package.json");
const tessDir = path.dirname(tessPkgPath);
const tessRequire = createRequire(tessPkgPath);
const coreDir = path.dirname(
  tessRequire.resolve("tesseract.js-core/package.json")
);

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
const coreVersion = JSON.parse(
  fs.readFileSync(path.join(coreDir, "package.json"), "utf8")
).version;

console.log(
  `Installed vendor/tesseract (tesseract.js@${tessVersion}, tesseract.js-core@${coreVersion})`
);
