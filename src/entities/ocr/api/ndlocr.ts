import type { DirMode } from "../../../shared/api";
import { getOpfsBytes, getOpfsText } from "../../../shared/api";

interface OrtTensor {
  readonly data: Float32Array | Int32Array | BigInt64Array;
  readonly dims: readonly number[];
  readonly type: string;
}

interface OrtSession {
  readonly inputNames: readonly string[];
  readonly outputNames: readonly string[];
  readonly inputMetadata?: unknown;
  readonly run: (feeds: Record<string, OrtTensor>) => Promise<Record<string, OrtTensor>>;
}

interface OrtGlobal {
  readonly env: {
    readonly wasm: {
      wasmPaths: string;
      numThreads: number;
      simd: boolean;
    };
    logLevel: string;
  };
  readonly Tensor: new (
    type: string,
    data: Float32Array | Int32Array | BigInt64Array,
    dims: number[],
  ) => OrtTensor;
  readonly InferenceSession: {
    readonly create: (
      buffer: Uint8Array,
      options: { executionProviders: string[]; graphOptimizationLevel: string },
    ) => Promise<OrtSession>;
  };
}

declare const ort: OrtGlobal;

type ModelKey = "deim" | "parseq30" | "parseq50" | "parseq100";
type ProgressCb = (status: string, progress: number) => void;

interface DetectedBox {
  readonly x1: number;
  readonly y1: number;
  readonly x2: number;
  readonly y2: number;
  readonly w: number;
  readonly h: number;
  readonly cx: number;
  readonly cy: number;
  readonly score: number;
  readonly className?: string;
}

const GH_RAW_BASE = "https://raw.githubusercontent.com/ndl-lab/ndlocr-lite/2.0.0/src";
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

const LINE_CLASS_NAMES = new Set([
  "line_main",
  "line_title",
  "line_caption",
  "line_ad",
  "line_note",
  "line_other",
]);

const IMAGENET_MEAN = [0.485, 0.456, 0.406] as const;
const IMAGENET_STD = [0.229, 0.224, 0.225] as const;

const state = {
  classNames: null as Map<number, string> | null,
  charset: null as string[] | null,
  sessions: new Map<ModelKey, OrtSession>(),
  pendingSessions: new Map<ModelKey, Promise<OrtSession>>(),
};

function getCtx2d(canvas: HTMLCanvasElement, willReadFrequently = false): CanvasRenderingContext2D {
  const ctx = canvas.getContext("2d", { willReadFrequently });
  if (!ctx) {
    throw new Error("2D Canvas コンテキストを取得できませんでした");
  }
  return ctx;
}

function configureOrt(): void {
  ort.env.wasm.wasmPaths = chrome.runtime.getURL("vendor/ort/");
  ort.env.wasm.numThreads = 1;
  ort.env.wasm.simd = true;
  ort.env.logLevel = "error";
}

function parseNdlYaml(yamlText: string): Map<number, string> {
  const names = new Map<number, string>();
  const lines = yamlText.replace(/\r\n/gu, "\n").split("\n");
  let inNames = false;
  let listIndex = 0;

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith("#")) {
      continue;
    }

    if (/^names\s*:/u.test(trimmed)) {
      inNames = true;
      const inlineMatch = /^names\s*:\s*\[(.+)\]\s*$/u.exec(trimmed);
      if (inlineMatch) {
        inlineMatch[1].split(",").forEach((item, idx) => {
          const cleaned = item.trim().replace(/^['"]|['"]$/gu, "");
          if (cleaned) {
            names.set(idx, cleaned);
          }
        });
        inNames = false;
      }
      continue;
    }

    if (!inNames) {
      continue;
    }
    if (!/^\s/u.test(rawLine) && !trimmed.startsWith("-")) {
      inNames = false;
      continue;
    }
    const mapMatch = /^(\d+)\s*:\s*(.+)$/u.exec(trimmed);
    if (mapMatch) {
      const val = mapMatch[2].trim().replace(/^['"]|['"]$/gu, "");
      names.set(Number(mapMatch[1]), val);
      continue;
    }
    const listMatch = /^-\s*(.+)$/u.exec(trimmed);
    if (listMatch) {
      const val = listMatch[1].trim().replace(/^['"]|['"]$/gu, "");
      names.set(listIndex++, val);
    }
  }
  return names;
}

function parseMojiYaml(yamlText: string): string[] {
  const text = yamlText.replace(/\r\n/gu, "\n");
  const match = /charset_train\s*:\s*([^\n]+)/u.exec(text);
  if (!match) {
    throw new Error("NDLmoji.yaml から charset_train を読み取れませんでした");
  }
  let raw = match[1].trim();
  if (raw.startsWith('"') && raw.endsWith('"')) {
    try {
      const parsed: unknown = JSON.parse(raw);
      if (typeof parsed === "string") {
        raw = parsed;
      }
    } catch {
      raw = raw.slice(1, -1).replace(/\\"/gu, '"').replace(/\\\\/gu, "\\");
    }
  } else if (raw.startsWith("'") && raw.endsWith("'")) {
    raw = raw.slice(1, -1).replace(/''/gu, "'");
  }
  return Array.from(raw);
}

async function ensureConfigs(): Promise<void> {
  if (!state.classNames) {
    const ndlText = await getOpfsText(ASSETS.ndlYaml.file, ASSETS.ndlYaml.urls);
    state.classNames = parseNdlYaml(ndlText);
  }
  if (!state.charset) {
    const mojiText = await getOpfsText(ASSETS.mojiYaml.file, ASSETS.mojiYaml.urls);
    state.charset = parseMojiYaml(mojiText);
  }
}

interface InputMeta {
  readonly name?: string;
  readonly shape?: unknown;
  readonly dimensions?: unknown;
  readonly type?: string;
}

function getInputMeta(session: OrtSession, inputName: string): InputMeta | undefined {
  const raw = session.inputMetadata;
  if (!raw || typeof raw !== "object") {
    return undefined;
  }
  if (Array.isArray(raw)) {
    return (raw as InputMeta[]).find((m) => m.name === inputName);
  }
  return (raw as Record<string, InputMeta | undefined>)[inputName];
}

function extractInputHW(
  session: OrtSession,
  fallbackH: number,
  fallbackW: number,
): { readonly h: number; readonly w: number } {
  const inputName = session.inputNames[0];
  const meta = getInputMeta(session, inputName);
  const shape = meta?.shape ?? meta?.dimensions;
  if (Array.isArray(shape) && shape.length === 4) {
    const h = Number(shape[2]);
    const w = Number(shape[3]);
    if (Number.isFinite(h) && h > 0 && Number.isFinite(w) && w > 0) {
      return { h, w };
    }
  }
  return { h: fallbackH, w: fallbackW };
}

async function getSession(
  key: ModelKey,
  label: string,
  onProgress?: ProgressCb,
): Promise<OrtSession> {
  const cached = state.sessions.get(key);
  if (cached) {
    return cached;
  }
  const pending = state.pendingSessions.get(key);
  if (pending) {
    return await pending;
  }

  const promise = (async (): Promise<OrtSession> => {
    configureOrt();
    const asset = ASSETS[key];
    const bytes = await getOpfsBytes(asset.file, asset.urls, (p) => {
      if (onProgress) {
        onProgress(`${label}を取得中...`, p);
      }
    });
    if (onProgress) {
      onProgress(`${label}を初期化中...`, 0);
    }

    const session = await ort.InferenceSession.create(new Uint8Array(bytes), {
      executionProviders: ["wasm"],
      graphOptimizationLevel: "all",
    });
    state.sessions.set(key, session);
    return session;
  })().finally(() => {
    state.pendingSessions.delete(key);
  });

  state.pendingSessions.set(key, promise);
  return await promise;
}

function detectDarkBackground(canvas: HTMLCanvasElement): boolean {
  const sample = document.createElement("canvas");
  sample.width = 32;
  sample.height = 32;
  const ctx = getCtx2d(sample, true);
  ctx.drawImage(canvas, 0, 0, 32, 32);
  const data = ctx.getImageData(0, 0, 32, 32).data;
  let darkCount = 0;
  const total = 32 * 32;
  for (let i = 0; i < total; i++) {
    const p = i * 4;
    const lum = 0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2];
    if (lum < 128) {
      darkCount++;
    }
  }
  return darkCount / total > 0.55;
}

function overlapRatio(
  a: DetectedBox,
  b: DetectedBox,
): { readonly iou: number; readonly contain: number } {
  const x1 = Math.max(a.x1, b.x1);
  const y1 = Math.max(a.y1, b.y1);
  const x2 = Math.min(a.x2, b.x2);
  const y2 = Math.min(a.y2, b.y2);
  const inter = Math.max(0, x2 - x1) * Math.max(0, y2 - y1);
  if (inter <= 0) {
    return { iou: 0, contain: 0 };
  }
  const areaA = (a.x2 - a.x1) * (a.y2 - a.y1);
  const areaB = (b.x2 - b.x1) * (b.y2 - b.y1);
  return {
    iou: inter / Math.max(1e-6, areaA + areaB - inter),
    contain: inter / Math.max(1e-6, Math.min(areaA, areaB)),
  };
}

function nms(
  boxes: readonly DetectedBox[],
  iouThreshold = 0.35,
  containThreshold = 0.7,
): DetectedBox[] {
  const sorted = boxes.toSorted((a, b) => b.score - a.score);
  const kept: DetectedBox[] = [];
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

function resolveDeimOutputs(
  session: OrtSession,
  outputs: Record<string, OrtTensor>,
): {
  readonly labelsTensor: OrtTensor;
  readonly boxesTensor: OrtTensor;
  readonly scoresTensor: OrtTensor;
} | null {
  let labelsTensor: OrtTensor | null = null;
  let boxesTensor: OrtTensor | null = null;
  let scoresTensor: OrtTensor | null = null;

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
      } else if (!labelsTensor && (t.type === "int64" || t.type === "int32")) {
        labelsTensor = t;
      } else if (!scoresTensor && t.type === "float32") {
        scoresTensor = t;
      }
    }
  }

  if (!labelsTensor || !boxesTensor || !scoresTensor) {
    return null;
  }
  return { labelsTensor, boxesTensor, scoresTensor };
}

async function detectLines(
  sourceCanvas: HTMLCanvasElement,
  invertDark: boolean,
  onProgress?: ProgressCb,
): Promise<DetectedBox[]> {
  const session = await getSession("deim", "レイアウトモデル", onProgress);
  const { h: inH, w: inW } = extractInputHW(session, 800, 800);

  const srcW = sourceCanvas.width;
  const srcH = sourceCanvas.height;
  const paddedSize = Math.max(srcW, srcH);

  const inCanvas = document.createElement("canvas");
  inCanvas.width = inW;
  inCanvas.height = inH;
  const inCtx = getCtx2d(inCanvas, true);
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
  for (let i = 0; i < planeSize; i++) {
    const p = i * 4;
    const r = invertDark ? 255 - rgba[p] : rgba[p];
    const g = invertDark ? 255 - rgba[p + 1] : rgba[p + 1];
    const b = invertDark ? 255 - rgba[p + 2] : rgba[p + 2];
    tensorData[i] = (r / 255 - IMAGENET_MEAN[0]) / IMAGENET_STD[0];
    tensorData[planeSize + i] = (g / 255 - IMAGENET_MEAN[1]) / IMAGENET_STD[1];
    tensorData[2 * planeSize + i] = (b / 255 - IMAGENET_MEAN[2]) / IMAGENET_STD[2];
  }

  const feeds: Record<string, OrtTensor> = {};
  feeds[session.inputNames[0]] = new ort.Tensor("float32", tensorData, [1, 3, inH, inW]);

  if (session.inputNames.length > 1) {
    const sizeName = session.inputNames[1];
    const meta = getInputMeta(session, sizeName);
    if (meta?.type === "int32") {
      feeds[sizeName] = new ort.Tensor("int32", new Int32Array([paddedSize, paddedSize]), [1, 2]);
    } else {
      feeds[sizeName] = new ort.Tensor(
        "int64",
        new BigInt64Array([BigInt(paddedSize), BigInt(paddedSize)]),
        [1, 2],
      );
    }
  }

  const outputs = await session.run(feeds);
  const resolved = resolveDeimOutputs(session, outputs);
  if (!resolved || !state.classNames) {
    return [];
  }

  const labels = resolved.labelsTensor.data;
  const boxes = resolved.boxesTensor.data;
  const scores = resolved.scoresTensor.data;
  const count = scores.length;

  const lineClassIds = new Set<number>();
  for (const [id, name] of state.classNames.entries()) {
    const isLine = LINE_CLASS_NAMES.has(name) || name.startsWith("line_");
    if (isLine && !name.includes("ruby")) {
      lineClassIds.add(id);
    }
  }

  const detected: DetectedBox[] = [];
  for (let i = 0; i < count; i++) {
    const score = Number(scores[i]);
    if (score < 0.35) {
      continue;
    }

    const classId = Number(labels[i]) - 1;
    if (lineClassIds.size > 0 && !lineClassIds.has(classId)) {
      continue;
    }

    const x1 = Math.max(0, Math.min(srcW, Number(boxes[i * 4])));
    const y1 = Math.max(0, Math.min(srcH, Number(boxes[i * 4 + 1])));
    const x2 = Math.max(0, Math.min(srcW, Number(boxes[i * 4 + 2])));
    const y2 = Math.max(0, Math.min(srcH, Number(boxes[i * 4 + 3])));
    const w = x2 - x1;
    const h = y2 - y1;
    if (w < 4 || h < 4) {
      continue;
    }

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
      className: state.classNames.get(classId) ?? "",
    });
  }

  return nms(detected, 0.35, 0.7);
}

function sortLines(
  lines: readonly DetectedBox[],
  dirMode: DirMode,
): { readonly lines: DetectedBox[]; readonly isVerticalBlock: boolean } {
  if (lines.length <= 1) {
    const vertical =
      dirMode === "v"
        ? true
        : dirMode === "h"
          ? false
          : lines.length === 1 && lines[0].h > lines[0].w * 1.15;
    return { lines: [...lines], isVerticalBlock: vertical };
  }

  const isVerticalBlock =
    dirMode === "v"
      ? true
      : dirMode === "h"
        ? false
        : lines.filter((l) => l.h > l.w * 1.15).length * 2 >= lines.length;

  if (isVerticalBlock) {
    const sortedW = lines.map((l) => l.w).toSorted((a, b) => a - b);
    const medianW = sortedW[Math.floor(lines.length / 2)] || 20;
    const colTol = Math.max(10, medianW * 0.65);

    const byRight = lines.toSorted((a, b) => b.cx - a.cx);
    const columns: Array<{ cx: number; items: DetectedBox[] }> = [];
    for (const line of byRight) {
      const col = columns.find((c) => Math.abs(c.cx - line.cx) <= colTol);
      if (col) {
        col.items.push(line);
        col.cx = col.items.reduce((acc, item) => acc + item.cx, 0) / col.items.length;
      } else {
        columns.push({ cx: line.cx, items: [line] });
      }
    }
    columns.sort((a, b) => b.cx - a.cx);
    const ordered: DetectedBox[] = [];
    for (const col of columns) {
      col.items.sort((a, b) => a.y1 - b.y1);
      ordered.push(...col.items);
    }
    return { lines: ordered, isVerticalBlock: true };
  }

  const sortedH = lines.map((l) => l.h).toSorted((a, b) => a - b);
  const medianH = sortedH[Math.floor(lines.length / 2)] || 20;
  const rowTol = Math.max(8, medianH * 0.55);

  const byTop = lines.toSorted((a, b) => a.cy - b.cy);
  const rows: Array<{ cy: number; items: DetectedBox[] }> = [];
  for (const line of byTop) {
    const row = rows.find((r) => Math.abs(r.cy - line.cy) <= rowTol);
    if (row) {
      row.items.push(line);
      row.cy = row.items.reduce((acc, item) => acc + item.cy, 0) / row.items.length;
    } else {
      rows.push({ cy: line.cy, items: [line] });
    }
  }
  rows.sort((a, b) => a.cy - b.cy);
  const ordered: DetectedBox[] = [];
  for (const row of rows) {
    row.items.sort((a, b) => a.x1 - b.x1);
    ordered.push(...row.items);
  }
  return { lines: ordered, isVerticalBlock: false };
}

function cropLineCanvas(
  sourceCanvas: HTMLCanvasElement,
  box: DetectedBox,
  isVertical: boolean,
): HTMLCanvasElement {
  const pad = 2;
  const sx = Math.max(0, Math.floor(box.x1 - pad));
  const sy = Math.max(0, Math.floor(box.y1 - pad));
  const ex = Math.min(sourceCanvas.width, Math.ceil(box.x2 + pad));
  const ey = Math.min(sourceCanvas.height, Math.ceil(box.y2 + pad));
  const sw = Math.max(1, ex - sx);
  const sh = Math.max(1, ey - sy);

  const lineCanvas = document.createElement("canvas");
  if (isVertical) {
    lineCanvas.width = sh;
    lineCanvas.height = sw;
    const ctx = getCtx2d(lineCanvas);
    ctx.translate(0, sw);
    ctx.rotate(-Math.PI / 2);
    ctx.drawImage(sourceCanvas, sx, sy, sw, sh, 0, 0, sw, sh);
    return lineCanvas;
  }
  lineCanvas.width = sw;
  lineCanvas.height = sh;
  const ctx = getCtx2d(lineCanvas);
  ctx.drawImage(sourceCanvas, sx, sy, sw, sh, 0, 0, sw, sh);
  return lineCanvas;
}

let parseqScratchCanvas: HTMLCanvasElement | null = null;
let parseqScratchCtx: CanvasRenderingContext2D | null = null;

function getParseqScratch(inW: number, inH: number): CanvasRenderingContext2D {
  if (!parseqScratchCanvas || !parseqScratchCtx) {
    parseqScratchCanvas = document.createElement("canvas");
    parseqScratchCtx = getCtx2d(parseqScratchCanvas, true);
  }
  if (parseqScratchCanvas.width !== inW || parseqScratchCanvas.height !== inH) {
    parseqScratchCanvas.width = inW;
    parseqScratchCanvas.height = inH;
  }
  return parseqScratchCtx;
}

async function runParseqModel(
  modelKey: Exclude<ModelKey, "deim">,
  label: string,
  lineCanvas: HTMLCanvasElement,
  invertDark: boolean,
  onProgress?: ProgressCb,
): Promise<string> {
  const session = await getSession(modelKey, label, onProgress);
  const fallbackW = modelKey === "parseq100" ? 768 : modelKey === "parseq50" ? 384 : 256;
  const { h: inH, w: inW } = extractInputHW(session, 24, fallbackW);

  const scratchCtx = getParseqScratch(inW, inH);
  scratchCtx.imageSmoothingEnabled = true;
  scratchCtx.imageSmoothingQuality = "high";
  scratchCtx.drawImage(lineCanvas, 0, 0, inW, inH);

  const rgba = scratchCtx.getImageData(0, 0, inW, inH).data;
  const planeSize = inW * inH;
  const tensorData = new Float32Array(3 * planeSize);
  for (let i = 0; i < planeSize; i++) {
    const p = i * 4;
    const b = invertDark ? 255 - rgba[p + 2] : rgba[p + 2];
    const g = invertDark ? 255 - rgba[p + 1] : rgba[p + 1];
    const r = invertDark ? 255 - rgba[p] : rgba[p];
    tensorData[i] = b / 127.5 - 1.0;
    tensorData[planeSize + i] = g / 127.5 - 1.0;
    tensorData[2 * planeSize + i] = r / 127.5 - 1.0;
  }

  const inputName = session.inputNames[0];
  const outputs = await session.run({
    [inputName]: new ort.Tensor("float32", tensorData, [1, 3, inH, inW]),
  });

  const outTensor = outputs[session.outputNames[0]];
  const logits = outTensor.data as Float32Array;
  const dims = outTensor.dims;
  const seqLen = dims[dims.length - 2];
  const vocabSize = dims[dims.length - 1];

  const chars: string[] = [];
  const charset = state.charset ?? [];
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
    if (bestIdx === 0) {
      break;
    }
    const ch = charset[bestIdx - 1];
    if (ch !== undefined) {
      chars.push(ch);
    }
  }

  return chars.join("");
}

async function recognizeLineCascade(
  lineCanvas: HTMLCanvasElement,
  invertDark: boolean,
  onProgress?: ProgressCb,
): Promise<string> {
  const aspect = lineCanvas.width / Math.max(1, lineCanvas.height);

  if (aspect > 36) {
    const text = await runParseqModel(
      "parseq100",
      "文字認識モデル(100)",
      lineCanvas,
      invertDark,
      onProgress,
    );
    return text.trim();
  }

  if (aspect > 13) {
    let text = await runParseqModel(
      "parseq50",
      "文字認識モデル(50)",
      lineCanvas,
      invertDark,
      onProgress,
    );
    if (Array.from(text).length >= 45) {
      text = await runParseqModel(
        "parseq100",
        "文字認識モデル(100)",
        lineCanvas,
        invertDark,
        onProgress,
      );
    }
    return text.trim();
  }

  let text = await runParseqModel(
    "parseq30",
    "文字認識モデル(30)",
    lineCanvas,
    invertDark,
    onProgress,
  );
  if (Array.from(text).length >= 22) {
    text = await runParseqModel(
      "parseq50",
      "文字認識モデル(50)",
      lineCanvas,
      invertDark,
      onProgress,
    );
    if (Array.from(text).length >= 45) {
      text = await runParseqModel(
        "parseq100",
        "文字認識モデル(100)",
        lineCanvas,
        invertDark,
        onProgress,
      );
    }
  }
  return text.trim();
}

export async function warmNdlOcr(onProgress?: ProgressCb): Promise<void> {
  await ensureConfigs();
  await getSession("deim", "レイアウトモデル", onProgress);
}

export async function recognizeNdlOcr(
  canvas: HTMLCanvasElement,
  dirMode: DirMode = "auto",
  onProgress?: ProgressCb,
  isCancelled?: () => boolean,
): Promise<string> {
  const checkAbort = (): void => {
    if (isCancelled && isCancelled()) {
      const err = new Error("cancelled");
      err.name = "AbortError";
      throw err;
    }
  };

  const invertDark = detectDarkBackground(canvas);
  await ensureConfigs();
  checkAbort();

  if (onProgress) {
    onProgress("レイアウト解析中...", 0);
  }
  await new Promise((r) => setTimeout(r, 0));
  checkAbort();
  let lines = await detectLines(canvas, invertDark, onProgress);
  checkAbort();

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
  const results: string[] = [];

  for (let i = 0; i < ordered.length; i++) {
    checkAbort();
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

    await new Promise((r) => setTimeout(r, 0));
    checkAbort();

    const text = await recognizeLineCascade(lineCanvas, invertDark, onProgress);
    checkAbort();
    if (text) {
      results.push(text);
    }
  }

  const jpChar =
    "[\\p{Script=Han}\\p{Script=Hiragana}\\p{Script=Katakana}ー―〜～、。・「」『』（）【】《》〈〉［］！？…‥]";
  const jpSpace = new RegExp(`(${jpChar})[ \\t\\u00a0\\u3000]+(?=${jpChar})`, "gu");
  return results
    .map((line) => line.replace(jpSpace, "$1"))
    .join("\n")
    .trim();
}
