// NDLOCR-Lite v2 (DEIMv2 レイアウト検出 + PARSeq カスケード文字認識) を
// onnxruntime-web + OPFS キャッシュ上で実行するエンジン。
// Model & Config Credit: National Diet Library (CC BY 4.0) - https://github.com/ndl-lab/ndlocr-lite
(() => {
  const GH_RAW_BASE =
    "https://raw.githubusercontent.com/ndl-lab/ndlocr-lite/2.0.0/src";
  const NDL_ONNX_BASE = "https://lab.ndl.go.jp/dataset/ndlocr-lite/onnx/v2";

  const ASSETS = {
    ndlYaml: {
      file: "ndl.yaml",
      urls: [`${GH_RAW_BASE}/config/ndl.yaml`],
    },
    mojiYaml: {
      file: "NDLmoji.yaml",
      urls: [`${GH_RAW_BASE}/config/NDLmoji.yaml`],
    },
    deim: {
      file: "deim-s-1024x1024-261124.onnx",
      urls: [
        `${GH_RAW_BASE}/model/deim-s-1024x1024-261124.onnx`,
        `${NDL_ONNX_BASE}/deim-s-1024x1024-261124.onnx`,
      ],
    },
    parseq30: {
      file: "parseq-ndl-24x256-30-tiny-499epoch-261124.onnx",
      urls: [
        `${GH_RAW_BASE}/model/parseq-ndl-24x256-30-tiny-499epoch-261124.onnx`,
        `${NDL_ONNX_BASE}/parseq-ndl-24x256-30-tiny-499epoch-261124.onnx`,
      ],
    },
    parseq50: {
      file: "parseq-ndl-24x384-50-tiny-278epoch-261124.onnx",
      urls: [
        `${GH_RAW_BASE}/model/parseq-ndl-24x384-50-tiny-278epoch-261124.onnx`,
        `${NDL_ONNX_BASE}/parseq-ndl-24x384-50-tiny-278epoch-261124.onnx`,
      ],
    },
    parseq100: {
      file: "parseq-ndl-24x768-100-tiny-153epoch-261124.onnx",
      urls: [
        `${GH_RAW_BASE}/model/parseq-ndl-24x768-100-tiny-153epoch-261124.onnx`,
        `${NDL_ONNX_BASE}/parseq-ndl-24x768-100-tiny-153epoch-261124.onnx`,
      ],
    },
  };

  // 本文・見出し・キャプション・注記・広告の行クラスのみ対象（ルビや図版ブロックは除外）
  const LINE_CLASS_NAMES = new Set([
    "line_main",
    "line_title",
    "line_caption",
    "line_ad",
    "line_note",
    "line_other",
  ]);

  const IMAGENET_MEAN = [0.485, 0.456, 0.406];
  const IMAGENET_STD = [0.229, 0.224, 0.225];

  const state = {
    classNames: null,
    charset: null,
    sessions: new Map(),
    providers: null,
  };

  function configureOrt() {
    ort.env.wasm.wasmPaths = chrome.runtime.getURL("vendor/ort/");
    // Chrome 拡張の Offscreen Document では COOP/COEP がないため WASM 側は単一スレッド SIMD を使用
    ort.env.wasm.numThreads = 1;
    ort.env.wasm.simd = true;
    ort.env.logLevel = "error";
  }

  async function resolveExecutionProviders() {
    if (state.providers) return state.providers;
    if (typeof navigator !== "undefined" && navigator.gpu) {
      try {
        const adapter = await navigator.gpu.requestAdapter();
        if (adapter) {
          state.providers = ["webgpu", "wasm"];
          return state.providers;
        }
      } catch {
        // WebGPU 非対応環境は WASM へフォールバック
      }
    }
    state.providers = ["wasm"];
    return state.providers;
  }

  function parseNdlYaml(yamlText) {
    const names = new Map();
    const lines = yamlText.replace(/\r\n/g, "\n").split("\n");
    let inNames = false;
    let listIndex = 0;

    for (const rawLine of lines) {
      const trimmed = rawLine.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;

      if (/^names\s*:/.test(trimmed)) {
        inNames = true;
        const inlineMatch = trimmed.match(/^names\s*:\s*\[(.+)\]\s*$/);
        if (inlineMatch) {
          inlineMatch[1].split(",").forEach((item, idx) => {
            const cleaned = item.trim().replace(/^['"]|['"]$/g, "");
            if (cleaned) names.set(idx, cleaned);
          });
          inNames = false;
        }
        continue;
      }

      if (inNames) {
        if (!/^\s/.test(rawLine) && !trimmed.startsWith("-")) {
          inNames = false;
          continue;
        }
        const mapMatch = trimmed.match(/^(\d+)\s*:\s*(.+)$/);
        if (mapMatch) {
          const val = mapMatch[2].trim().replace(/^['"]|['"]$/g, "");
          names.set(Number(mapMatch[1]), val);
          continue;
        }
        const listMatch = trimmed.match(/^-\s*(.+)$/);
        if (listMatch) {
          const val = listMatch[1].trim().replace(/^['"]|['"]$/g, "");
          names.set(listIndex++, val);
        }
      }
    }
    return names;
  }

  function parseMojiYaml(yamlText) {
    const text = yamlText.replace(/\r\n/g, "\n");
    const match = text.match(/charset_train\s*:\s*([^\n]+)/);
    if (!match) {
      throw new Error("NDLmoji.yaml から charset_train を読み取れませんでした");
    }
    let raw = match[1].trim();
    if (raw.startsWith('"') && raw.endsWith('"')) {
      try {
        raw = JSON.parse(raw);
      } catch {
        raw = raw.slice(1, -1).replace(/\\"/g, '"').replace(/\\\\/g, "\\");
      }
    } else if (raw.startsWith("'") && raw.endsWith("'")) {
      raw = raw.slice(1, -1).replace(/''/g, "'");
    }
    return Array.from(raw);
  }

  async function ensureConfigs() {
    if (!state.classNames) {
      const ndlText = await MojiSnapOpfs.getText(
        ASSETS.ndlYaml.file,
        ASSETS.ndlYaml.urls
      );
      state.classNames = parseNdlYaml(ndlText);
    }
    if (!state.charset) {
      const mojiText = await MojiSnapOpfs.getText(
        ASSETS.mojiYaml.file,
        ASSETS.mojiYaml.urls
      );
      state.charset = parseMojiYaml(mojiText);
    }
  }

  function extractInputHW(session, fallbackH, fallbackW) {
    const inputName = session.inputNames[0];
    const meta = session.inputMetadata?.find?.((m) => m.name === inputName) ||
      session.inputMetadata?.[inputName];
    const shape = meta?.shape || meta?.dimensions;
    if (Array.isArray(shape) && shape.length === 4) {
      const h = Number(shape[2]);
      const w = Number(shape[3]);
      if (Number.isFinite(h) && h > 0 && Number.isFinite(w) && w > 0) {
        return { h, w };
      }
    }
    return { h: fallbackH, w: fallbackW };
  }

  async function getSession(key, label, onProgress) {
    if (state.sessions.has(key)) {
      return state.sessions.get(key);
    }
    configureOrt();
    const asset = ASSETS[key];
    const bytes = await MojiSnapOpfs.getBytes(
      asset.file,
      asset.urls,
      (p) => onProgress && onProgress(`${label}を取得中...`, p)
    );
    if (onProgress) onProgress(`${label}を初期化中...`, 0);

    const providers = await resolveExecutionProviders();
    const modelBytes = new Uint8Array(bytes);
    let session;
    try {
      session = await ort.InferenceSession.create(modelBytes, {
        executionProviders: providers,
        graphOptimizationLevel: "all",
      });
    } catch {
      // WebGPU で初期化失敗した場合は即座に WASM へフォールバック
      state.providers = ["wasm"];
      session = await ort.InferenceSession.create(modelBytes, {
        executionProviders: ["wasm"],
        graphOptimizationLevel: "all",
      });
    }
    state.sessions.set(key, session);
    return session;
  }

  // 縮小サムネイルから高速にダークモード（黒背景＋白文字）かを判定する
  function detectDarkBackground(canvas) {
    const sample = document.createElement("canvas");
    sample.width = 32;
    sample.height = 32;
    const ctx = sample.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(canvas, 0, 0, 32, 32);
    const data = ctx.getImageData(0, 0, 32, 32).data;
    let darkCount = 0;
    const total = 32 * 32;
    for (let i = 0; i < total; i++) {
      const p = i * 4;
      const lum = 0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2];
      if (lum < 128) darkCount++;
    }
    return darkCount / total > 0.55;
  }

  function overlapRatio(a, b) {
    const x1 = Math.max(a.x1, b.x1);
    const y1 = Math.max(a.y1, b.y1);
    const x2 = Math.min(a.x2, b.x2);
    const y2 = Math.min(a.y2, b.y2);
    const inter = Math.max(0, x2 - x1) * Math.max(0, y2 - y1);
    if (inter <= 0) return { iou: 0, contain: 0 };
    const areaA = (a.x2 - a.x1) * (a.y2 - a.y1);
    const areaB = (b.x2 - b.x1) * (b.y2 - b.y1);
    return {
      iou: inter / Math.max(1e-6, areaA + areaB - inter),
      contain: inter / Math.max(1e-6, Math.min(areaA, areaB)),
    };
  }

  function nms(boxes, iouThreshold = 0.35, containThreshold = 0.7) {
    const sorted = [...boxes].sort((a, b) => b.score - a.score);
    const kept = [];
    for (const box of sorted) {
      const duplicate = kept.some((k) => {
        const { iou: ov, contain } = overlapRatio(k, box);
        return ov >= iouThreshold || contain >= containThreshold;
      });
      if (!duplicate) {
        kept.push(box);
      }
    }
    return kept;
  }

  async function detectLines(sourceCanvas, invertDark, onProgress) {
    const session = await getSession("deim", "レイアウトモデル", onProgress);
    const { h: inH, w: inW } = extractInputHW(session, 800, 800);

    const srcW = sourceCanvas.width;
    const srcH = sourceCanvas.height;
    const paddedSize = Math.max(srcW, srcH);

    // 中間キャンバスを作らず直接 inW x inH へアスペクト維持描画（左上詰め・余白は白）
    const inCanvas = document.createElement("canvas");
    inCanvas.width = inW;
    inCanvas.height = inH;
    const inCtx = inCanvas.getContext("2d", { willReadFrequently: true });
    inCtx.fillStyle = invertDark ? "#000000" : "#ffffff";
    inCtx.fillRect(0, 0, inW, inH);
    inCtx.imageSmoothingEnabled = true;
    inCtx.imageSmoothingQuality = "high";
    const drawW = Math.max(1, Math.round((srcW * inW) / paddedSize));
    const drawH = Math.max(1, Math.round((srcH * inH) / paddedSize));
    inCtx.drawImage(sourceCanvas, 0, 0, srcW, srcH, 0, 0, drawW, drawH);

    const rgba = inCtx.getImageData(0, 0, inW, inH).data;
    const planeSize = inW * inH;
    const tensorData = new Float32Array(3 * planeSize);
    if (invertDark) {
      for (let i = 0; i < planeSize; i++) {
        const p = i * 4;
        tensorData[i] =
          ((255 - rgba[p]) / 255 - IMAGENET_MEAN[0]) / IMAGENET_STD[0];
        tensorData[planeSize + i] =
          ((255 - rgba[p + 1]) / 255 - IMAGENET_MEAN[1]) / IMAGENET_STD[1];
        tensorData[2 * planeSize + i] =
          ((255 - rgba[p + 2]) / 255 - IMAGENET_MEAN[2]) / IMAGENET_STD[2];
      }
    } else {
      for (let i = 0; i < planeSize; i++) {
        const p = i * 4;
        tensorData[i] = (rgba[p] / 255 - IMAGENET_MEAN[0]) / IMAGENET_STD[0];
        tensorData[planeSize + i] =
          (rgba[p + 1] / 255 - IMAGENET_MEAN[1]) / IMAGENET_STD[1];
        tensorData[2 * planeSize + i] =
          (rgba[p + 2] / 255 - IMAGENET_MEAN[2]) / IMAGENET_STD[2];
      }
    }

    const feeds = {};
    feeds[session.inputNames[0]] = new ort.Tensor("float32", tensorData, [
      1,
      3,
      inH,
      inW,
    ]);

    if (session.inputNames.length > 1) {
      const sizeName = session.inputNames[1];
      const meta =
        session.inputMetadata?.find?.((m) => m.name === sizeName) ||
        session.inputMetadata?.[sizeName];
      if (meta?.type === "int32") {
        feeds[sizeName] = new ort.Tensor(
          "int32",
          new Int32Array([paddedSize, paddedSize]),
          [1, 2]
        );
      } else {
        feeds[sizeName] = new ort.Tensor(
          "int64",
          new BigInt64Array([BigInt(paddedSize), BigInt(paddedSize)]),
          [1, 2]
        );
      }
    }

    const outputs = await session.run(feeds);

    // 出力テンソルを名前または形状から安全に特定する
    let labelsTensor = null;
    let boxesTensor = null;
    let scoresTensor = null;

    for (const name of session.outputNames) {
      const t = outputs[name];
      const lname = name.toLowerCase();
      if (lname.includes("label") || lname.includes("class")) {
        labelsTensor = t;
      } else if (lname.includes("box")) {
        boxesTensor = t;
      } else if (lname.includes("score") || lname.includes("conf")) {
        scoresTensor = t;
      }
    }

    if (!labelsTensor || !boxesTensor || !scoresTensor) {
      for (const name of session.outputNames) {
        const t = outputs[name];
        if (!boxesTensor && t.dims[t.dims.length - 1] === 4) {
          boxesTensor = t;
        } else if (
          !labelsTensor &&
          (t.type === "int64" || t.type === "int32")
        ) {
          labelsTensor = t;
        } else if (!scoresTensor && t.type === "float32") {
          scoresTensor = t;
        }
      }
    }

    if (!labelsTensor || !boxesTensor || !scoresTensor) {
      return [];
    }

    const labels = labelsTensor.data;
    const boxes = boxesTensor.data;
    const scores = scoresTensor.data;
    const count = scores.length;

    const lineClassIds = new Set();
    for (const [id, name] of state.classNames.entries()) {
      if (LINE_CLASS_NAMES.has(name) || name.startsWith("line_")) {
        if (!name.includes("ruby")) {
          lineClassIds.add(id);
        }
      }
    }

    const detected = [];
    for (let i = 0; i < count; i++) {
      const score = Number(scores[i]);
      if (score < 0.35) continue;

      // DEIMv2 のラベル出力は 1-indexed のため 0-indexed の ndl.yaml に合わせて -1 する
      const classId = Number(labels[i]) - 1;
      if (lineClassIds.size > 0 && !lineClassIds.has(classId)) continue;

      const x1 = Math.max(0, Math.min(srcW, Number(boxes[i * 4])));
      const y1 = Math.max(0, Math.min(srcH, Number(boxes[i * 4 + 1])));
      const x2 = Math.max(0, Math.min(srcW, Number(boxes[i * 4 + 2])));
      const y2 = Math.max(0, Math.min(srcH, Number(boxes[i * 4 + 3])));
      const w = x2 - x1;
      const h = y2 - y1;
      if (w < 4 || h < 4) continue;

      detected.push({
        x1,
        y1,
        x2,
        y2,
        w,
        h,
        cx: (x1 + x2) * 0.5,
        cy: (y1 + y2) * 0.5,
        score,
        className: state.classNames.get(classId) || "",
      });
    }

    return nms(detected, 0.35, 0.7);
  }

  function sortLines(lines, dirMode) {
    if (lines.length <= 1) {
      const vertical =
        dirMode === "v"
          ? true
          : dirMode === "h"
            ? false
            : lines.length === 1 && lines[0].h > lines[0].w * 1.15;
      return { lines, isVerticalBlock: vertical };
    }

    let isVerticalBlock;
    if (dirMode === "v") {
      isVerticalBlock = true;
    } else if (dirMode === "h") {
      isVerticalBlock = false;
    } else {
      const vertCount = lines.filter((l) => l.h > l.w * 1.15).length;
      isVerticalBlock = vertCount * 2 >= lines.length;
    }

    if (isVerticalBlock) {
      // 縦書き：右から左へ列をグループ化し、同一列内は上から下
      const medianW =
        [...lines].map((l) => l.w).sort((a, b) => a - b)[
          Math.floor(lines.length / 2)
        ] || 20;
      const colTol = Math.max(10, medianW * 0.65);

      const byRight = [...lines].sort((a, b) => b.cx - a.cx);
      const columns = [];
      for (const line of byRight) {
        const col = columns.find((c) => Math.abs(c.cx - line.cx) <= colTol);
        if (col) {
          col.items.push(line);
          col.cx =
            col.items.reduce((acc, item) => acc + item.cx, 0) /
            col.items.length;
        } else {
          columns.push({ cx: line.cx, items: [line] });
        }
      }
      columns.sort((a, b) => b.cx - a.cx);
      const ordered = [];
      for (const col of columns) {
        col.items.sort((a, b) => a.y1 - b.y1);
        ordered.push(...col.items);
      }
      return { lines: ordered, isVerticalBlock: true };
    }

    // 横書き：上から下へ行をグループ化し、同一行内は左から右
    const medianH =
      [...lines].map((l) => l.h).sort((a, b) => a - b)[
        Math.floor(lines.length / 2)
      ] || 20;
    const rowTol = Math.max(8, medianH * 0.55);

    const byTop = [...lines].sort((a, b) => a.cy - b.cy);
    const rows = [];
    for (const line of byTop) {
      const row = rows.find((r) => Math.abs(r.cy - line.cy) <= rowTol);
      if (row) {
        row.items.push(line);
        row.cy =
          row.items.reduce((acc, item) => acc + item.cy, 0) / row.items.length;
      } else {
        rows.push({ cy: line.cy, items: [line] });
      }
    }
    rows.sort((a, b) => a.cy - b.cy);
    const ordered = [];
    for (const row of rows) {
      row.items.sort((a, b) => a.x1 - b.x1);
      ordered.push(...row.items);
    }
    return { lines: ordered, isVerticalBlock: false };
  }

  function cropLineCanvas(sourceCanvas, box, isVertical) {
    const pad = 2;
    const sx = Math.max(0, Math.floor(box.x1 - pad));
    const sy = Math.max(0, Math.floor(box.y1 - pad));
    const ex = Math.min(sourceCanvas.width, Math.ceil(box.x2 + pad));
    const ey = Math.min(sourceCanvas.height, Math.ceil(box.y2 + pad));
    const sw = Math.max(1, ex - sx);
    const sh = Math.max(1, ey - sy);

    const lineCanvas = document.createElement("canvas");
    if (isVertical) {
      // 縦書き行を反時計回りに90度回転して左→右の横帯にする
      lineCanvas.width = sh;
      lineCanvas.height = sw;
      const ctx = lineCanvas.getContext("2d");
      ctx.translate(0, sw);
      ctx.rotate(-Math.PI / 2);
      ctx.drawImage(sourceCanvas, sx, sy, sw, sh, 0, 0, sw, sh);
    } else {
      lineCanvas.width = sw;
      lineCanvas.height = sh;
      const ctx = lineCanvas.getContext("2d");
      ctx.drawImage(sourceCanvas, sx, sy, sw, sh, 0, 0, sw, sh);
    }
    return lineCanvas;
  }

  const parseqScratchCanvas = document.createElement("canvas");
  const parseqScratchCtx = parseqScratchCanvas.getContext("2d", {
    willReadFrequently: true,
  });

  async function runParseqModel(
    modelKey,
    label,
    lineCanvas,
    invertDark,
    onProgress
  ) {
    const session = await getSession(modelKey, label, onProgress);
    const fallbackW =
      modelKey === "parseq100" ? 768 : modelKey === "parseq50" ? 384 : 256;
    const { h: inH, w: inW } = extractInputHW(session, 24, fallbackW);

    if (
      parseqScratchCanvas.width !== inW ||
      parseqScratchCanvas.height !== inH
    ) {
      parseqScratchCanvas.width = inW;
      parseqScratchCanvas.height = inH;
    }
    parseqScratchCtx.imageSmoothingEnabled = true;
    parseqScratchCtx.imageSmoothingQuality = "high";
    parseqScratchCtx.drawImage(lineCanvas, 0, 0, inW, inH);

    const rgba = parseqScratchCtx.getImageData(0, 0, inW, inH).data;
    const planeSize = inW * inH;
    const tensorData = new Float32Array(3 * planeSize);
    // PARSeq-NDL は BGR 順、[-1, 1] 正規化 (pixel / 127.5 - 1.0)
    if (invertDark) {
      for (let i = 0; i < planeSize; i++) {
        const p = i * 4;
        tensorData[i] = (255 - rgba[p + 2]) / 127.5 - 1.0; // B
        tensorData[planeSize + i] = (255 - rgba[p + 1]) / 127.5 - 1.0; // G
        tensorData[2 * planeSize + i] = (255 - rgba[p]) / 127.5 - 1.0; // R
      }
    } else {
      for (let i = 0; i < planeSize; i++) {
        const p = i * 4;
        tensorData[i] = rgba[p + 2] / 127.5 - 1.0; // B
        tensorData[planeSize + i] = rgba[p + 1] / 127.5 - 1.0; // G
        tensorData[2 * planeSize + i] = rgba[p] / 127.5 - 1.0; // R
      }
    }

    const inputName = session.inputNames[0];
    const outputs = await session.run({
      [inputName]: new ort.Tensor("float32", tensorData, [1, 3, inH, inW]),
    });

    const outTensor = outputs[session.outputNames[0]];
    const logits = outTensor.data;
    const dims = outTensor.dims;
    const seqLen = dims[dims.length - 2];
    const vocabSize = dims[dims.length - 1];

    const chars = [];
    for (let t = 0; t < seqLen; t++) {
      const offset = t * vocabSize;
      let bestIdx = 0;
      let bestVal = logits[offset];
      for (let v = 1; v < vocabSize; v++) {
        const val = logits[offset + v];
        if (val > bestVal) {
          bestVal = val;
          bestIdx = v;
        }
      }
      // 0 = EOS ([E])
      if (bestIdx === 0) break;
      const ch = state.charset[bestIdx - 1];
      if (ch !== undefined) chars.push(ch);
    }

    return chars.join("");
  }

  async function recognizeLineCascade(lineCanvas, invertDark, onProgress) {
    const aspect = lineCanvas.width / Math.max(1, lineCanvas.height);

    // 長い行は最初から高解像度モデルへ直接振り分ける（文字潰れ防止 + 2回推論の省略）
    if (aspect > 36) {
      const text = await runParseqModel(
        "parseq100",
        "文字認識モデル(100)",
        lineCanvas,
        invertDark,
        onProgress
      );
      return text.trim();
    }

    if (aspect > 13) {
      let text = await runParseqModel(
        "parseq50",
        "文字認識モデル(50)",
        lineCanvas,
        invertDark,
        onProgress
      );
      if (Array.from(text).length >= 45) {
        text = await runParseqModel(
          "parseq100",
          "文字認識モデル(100)",
          lineCanvas,
          invertDark,
          onProgress
        );
      }
      return text.trim();
    }

    let text = await runParseqModel(
      "parseq30",
      "文字認識モデル(30)",
      lineCanvas,
      invertDark,
      onProgress
    );
    if (Array.from(text).length >= 22) {
      text = await runParseqModel(
        "parseq50",
        "文字認識モデル(50)",
        lineCanvas,
        invertDark,
        onProgress
      );
      if (Array.from(text).length >= 45) {
        text = await runParseqModel(
          "parseq100",
          "文字認識モデル(100)",
          lineCanvas,
          invertDark,
          onProgress
        );
      }
    }
    return text.trim();
  }

  async function warm(onProgress) {
    await ensureConfigs();
    await Promise.all([
      getSession("deim", "レイアウトモデル", onProgress),
      getSession("parseq50", "文字認識モデル", onProgress),
      getSession("parseq30", "文字認識モデル", onProgress),
    ]);
  }

  async function recognize(canvas, dirMode = "auto", onProgress) {
    const invertDark = detectDarkBackground(canvas);
    await ensureConfigs();

    if (onProgress) onProgress("レイアウト解析中...", 0.08);
    let lines = await detectLines(canvas, invertDark, onProgress);

    // 1行だけの極小切り抜きなどで検出ゼロの場合は画像全体を1行として認識
    if (lines.length === 0) {
      lines = [
        {
          x1: 0,
          y1: 0,
          x2: canvas.width,
          y2: canvas.height,
          w: canvas.width,
          h: canvas.height,
          cx: canvas.width * 0.5,
          cy: canvas.height * 0.5,
          score: 1,
        },
      ];
    }

    const { lines: ordered, isVerticalBlock } = sortLines(lines, dirMode);
    const results = [];

    for (let i = 0; i < ordered.length; i++) {
      const box = ordered[i];
      const lineIsVertical =
        dirMode === "v"
          ? true
          : dirMode === "h"
            ? false
            : isVerticalBlock
              ? box.h >= box.w * 0.8
              : box.h > box.w * 1.4;
      const lineCanvas = cropLineCanvas(canvas, box, lineIsVertical);

      if (onProgress) {
        const ratio = 0.15 + (0.85 * i) / ordered.length;
        onProgress("OCR認識中...", ratio);
      }

      const text = await recognizeLineCascade(
        lineCanvas,
        invertDark,
        onProgress
      );
      if (text) results.push(text);
    }

    if (onProgress) onProgress("OCR認識中...", 1);

    // 日本語文字・約物の間にまれに入る不要スペースだけ除去（英単語間は維持）
    const jpChar =
      "[\\p{Script=Han}\\p{Script=Hiragana}\\p{Script=Katakana}ー―〜～、。・「」『』（）【】《》〈〉［］！？…‥]";
    const jpSpace = new RegExp(`(${jpChar})[ \\t\\u00a0\\u3000]+(?=${jpChar})`, "gu");
    return results
      .map((line) => line.replace(jpSpace, "$1"))
      .join("\n")
      .trim();
  }

  self.MojiSnapNdlOcr = { warm, recognize };
})();
