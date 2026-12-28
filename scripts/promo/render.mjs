import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { vanillaExtractPlugin } from "@vanilla-extract/vite-plugin";
import react from "@vitejs/plugin-react";
import { build } from "vite";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(scriptDir, "../..");
const promoDir = path.join(rootDir, "promo");
const generatedDir = path.join(promoDir, ".generated", "extension");
const bundleOnly = process.argv.includes("--bundle-only");
const shotsOnly = process.argv.includes("--shots-only");

const SLIDES = [
  ["Capture", "out/capture.png"],
  ["Clipboard", "out/clipboard.png"],
  ["Columns", "out/columns.png"],
];

async function buildExtensionUi() {
  fs.rmSync(path.join(promoDir, ".generated"), { recursive: true, force: true });
  fs.mkdirSync(generatedDir, { recursive: true });

  await build({
    root: rootDir,
    configFile: false,
    publicDir: false,
    plugins: [vanillaExtractPlugin(), react()],
    define: {
      "process.env.NODE_ENV": JSON.stringify("production"),
    },
    build: {
      outDir: generatedDir,
      emptyOutDir: true,
      sourcemap: false,
      minify: false,
      cssCodeSplit: false,
      lib: {
        entry: path.join(promoDir, "src/shared/ui/extension.ts"),
        formats: ["es"],
        fileName: () => "ui.mjs",
      },
      rolldownOptions: {
        external: ["react", "react-dom", "react/jsx-runtime"],
      },
    },
    logLevel: "warn",
  });

  const cssFile = fs.readdirSync(generatedDir).find((f) => f.endsWith(".css"));
  if (!cssFile) {
    throw new Error("[promo:render] Failed to locate generated CSS from vanilla-extract");
  }
  const rawCssPath = path.join(generatedDir, cssFile);
  const rawCss = fs.readFileSync(rawCssPath, "utf8");
  fs.rmSync(rawCssPath, { force: true });

  const scopedCss =
    rawCss
      .replaceAll(":host", ".mojisnap-real-ui")
      .replace(/\ball\s*:\s*initial\s*;?/gu, "")
      .replace(
        /\bheight\s*:\s*min\(560px\s*,\s*76vh\)/gu,
        "height: min(440px, calc(100% - 40px))",
      ) + "\n.mojisnap-real-ui, .mojisnap-real-ui * { animation-delay: -1s !important; }\n";

  const mjsPath = path.join(generatedDir, "ui.mjs");
  fs.appendFileSync(mjsPath, `\nexport const EXTENSION_UI_CSS = ${JSON.stringify(scopedCss)};\n`);

  fs.writeFileSync(
    path.join(generatedDir, "ui.d.mts"),
    'export * from "../../src/shared/ui/extension";\nexport declare const EXTENSION_UI_CSS: string;\n',
    "utf8",
  );

  console.log("[promo:render] Built extension UI bundle -> promo/.generated/extension/ui.mjs");
}

function renderRemotion() {
  const remotionBin = path.join(promoDir, "node_modules", ".bin", "remotion");
  if (!fs.existsSync(remotionBin)) {
    throw new Error(
      "[promo:render] promo/node_modules/.bin/remotion not found. Run pnpm install in promo/.",
    );
  }

  for (const [id, out] of SLIDES) {
    execFileSync(remotionBin, ["still", "src/app/index.tsx", id, out], {
      cwd: promoDir,
      stdio: "inherit",
    });
  }

  if (!shotsOnly) {
    execFileSync(remotionBin, ["render", "src/app/index.tsx", "Promo", "out/promo.mp4"], {
      cwd: promoDir,
      stdio: "inherit",
    });
  }
}

await buildExtensionUi();
if (!bundleOnly) {
  renderRemotion();
}
