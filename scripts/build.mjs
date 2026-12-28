import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { vanillaExtractPlugin } from "@vanilla-extract/vite-plugin";
import react from "@vitejs/plugin-react";
import { build } from "vite";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(scriptDir, "..");
const distDir = path.join(rootDir, "dist");
const isWatch = process.argv.includes("--watch");

const CSS_PLACEHOLDER_RE = /["'`]__MOJISNAP_INLINE_CSS__["'`]/gu;

function copyStaticAssets() {
  fs.mkdirSync(distDir, { recursive: true });

  for (const name of ["manifest.json", "offscreen.html"]) {
    const src = path.join(rootDir, "public", name);
    if (fs.existsSync(src)) {
      fs.copyFileSync(src, path.join(distDir, name));
    }
  }

  const iconsSrc = path.join(rootDir, "icons");
  const iconsDst = path.join(distDir, "icons");
  if (fs.existsSync(iconsSrc)) {
    fs.mkdirSync(iconsDst, { recursive: true });
    for (const file of fs.readdirSync(iconsSrc)) {
      if (file.endsWith(".png")) {
        fs.copyFileSync(path.join(iconsSrc, file), path.join(iconsDst, file));
      }
    }
  }

  const ortPkgDir = path.join(rootDir, "node_modules", "onnxruntime-web");
  const ortDistDir = path.join(ortPkgDir, "dist");
  const ortOutDir = path.join(distDir, "vendor", "ort");
  if (fs.existsSync(ortDistDir)) {
    fs.mkdirSync(ortOutDir, { recursive: true });
    const runtimeFiles = fs
      .readdirSync(ortDistDir)
      .filter(
        (f) => f === "ort.min.js" || /^ort-wasm-simd-threaded(\.jsep)?\.(wasm|mjs)$/u.test(f),
      );
    for (const file of runtimeFiles) {
      fs.copyFileSync(path.join(ortDistDir, file), path.join(ortOutDir, file));
    }
    const licenseSrc = path.join(ortPkgDir, "LICENSE");
    if (fs.existsSync(licenseSrc)) {
      fs.copyFileSync(licenseSrc, path.join(ortOutDir, "LICENSE"));
    }
  }
}

// vanilla-extract が出力した CSS を content.js へ同期インライン埋め込みし、
// Shadow DOM 内で FOUC ゼロ＆ホストページ完全隔離で適用できるようにするプラグイン
function inlineContentCssPlugin() {
  return {
    name: "mojisnap-inline-content-css",
    closeBundle() {
      const jsPath = path.join(distDir, "content.js");
      const cssCandidates = fs.readdirSync(distDir).filter((f) => f.endsWith(".css"));
      if (!fs.existsSync(jsPath)) {
        return;
      }

      let css = "";
      for (const file of cssCandidates) {
        const cssPath = path.join(distDir, file);
        css += fs.readFileSync(cssPath, "utf8");
        fs.rmSync(cssPath, { force: true });
      }

      const js = fs.readFileSync(jsPath, "utf8");
      if (!CSS_PLACEHOLDER_RE.test(js)) {
        throw new Error("[mojisnap] Failed to find CSS placeholder in dist/content.js");
      }
      CSS_PLACEHOLDER_RE.lastIndex = 0;
      fs.writeFileSync(
        jsPath,
        js.replace(CSS_PLACEHOLDER_RE, () => JSON.stringify(css)),
        "utf8",
      );
    },
  };
}

const entries = [
  {
    name: "content",
    entry: path.join(rootDir, "src/app/entrypoints/content/index.tsx"),
    fileName: "content.js",
    format: "iife",
    plugins: [vanillaExtractPlugin(), react(), inlineContentCssPlugin()],
  },
  {
    name: "background",
    entry: path.join(rootDir, "src/app/entrypoints/background/index.ts"),
    fileName: "background.js",
    format: "es",
    plugins: [],
  },
  {
    name: "offscreen",
    entry: path.join(rootDir, "src/app/entrypoints/offscreen/index.ts"),
    fileName: "offscreen.js",
    format: "es",
    plugins: [],
  },
];

async function run() {
  if (!isWatch) {
    fs.rmSync(distDir, { recursive: true, force: true });
  }
  copyStaticAssets();

  for (const target of entries) {
    await build({
      root: rootDir,
      configFile: false,
      publicDir: false,
      plugins: target.plugins,
      define: {
        "process.env.NODE_ENV": JSON.stringify("production"),
      },
      build: {
        outDir: distDir,
        emptyOutDir: false,
        sourcemap: false,
        minify: true,
        cssCodeSplit: false,
        watch: isWatch ? {} : undefined,
        lib: {
          entry: target.entry,
          name: `MojiSnap_${target.name}`,
          formats: [target.format],
          fileName: () => target.fileName,
        },
        rolldownOptions: {
          output: {
            codeSplitting: false,
          },
        },
      },
      logLevel: "info",
    });
  }

  console.log(
    isWatch ? "[mojisnap] Watching for changes -> dist/" : "[mojisnap] Build complete -> dist/",
  );
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
