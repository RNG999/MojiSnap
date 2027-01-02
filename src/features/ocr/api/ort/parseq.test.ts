import { describe, expect, it, vi } from "vitest";
import { just, nothing, ok } from "../../../../shared/model";
import { decodeParseqLogits } from "../../lib/parseq/decoder";
import { createVocabCache } from "../cache/vocab";
import { createScratchCanvases } from "../image/canvas";
import { runParseqInference } from "./parseq";
import { createSessionCache, type OrtSession, type OrtTensor } from "./session";

function createCanvas(width: number, height: number): HTMLCanvasElement {
  const ctx = {
    translate: vi.fn(),
    rotate: vi.fn(),
    drawImage: vi.fn(),
    getImageData: (_x: number, _y: number, w: number, h: number) => ({
      data: new Uint8ClampedArray(w * h * 4),
    }),
  };
  return vi.fn().mockReturnValue({ width, height, getContext: () => ctx })();
}

const tensor = (type: string, data: OrtTensor["data"], dims: readonly number[]): OrtTensor => ({
  type,
  data,
  dims,
});

const CHARSET = ["あ", "い", "う"];
const SEQ_LEN = 4;
const VOCAB_SIZE = 3;
const LOGITS = new Float32Array([0, 9, 0, 0, 0, 9, 0, 9, 0, 0, 0, 9]);
const BOX = {
  x1: 10,
  y1: 10,
  x2: 110,
  y2: 40,
  w: 100,
  h: 30,
  cx: 60,
  cy: 25,
  score: 0.9,
  className: nothing(),
  firstModel: nothing(),
};

function createEnv(session: OrtSession) {
  const sessions = createSessionCache();
  sessions.loaded.set("parseq30", session);
  const createElement = vi.fn().mockImplementation(() => createCanvas(0, 0));
  return {
    createElement,
    env: {
      sessions,
      vocab: { ...createVocabCache(), charset: just(CHARSET) },
      scratch: createScratchCanvases(),
      document: { createElement },
      ort: {
        env: { wasm: { wasmPaths: "", numThreads: 1, simd: true }, logLevel: "" },
        Tensor: vi.fn().mockImplementation(function Tensor(
          type: string,
          data: OrtTensor["data"],
          dims: readonly number[],
        ) {
          return tensor(type, data, dims);
        }),
        InferenceSession: { create: () => Promise.reject(new Error("no session is created")) },
      },
      wasm: { paths: "", canShareMemory: false, hardwareConcurrency: 1 },
      fetchEnv: {
        timeoutMs: 1,
        fetchAsset: () => Promise.reject(new Error("no fetch is expected")),
        crypto: { subtle: { digest: () => Promise.reject(new Error("no digest is expected")) } },
        navigator: {
          storage: { getDirectory: () => Promise.reject(new Error("no storage is expected")) },
        },
        downloads: new Map(),
      },
    },
  };
}

function infer(session: OrtSession, made = createEnv(session)) {
  return runParseqInference({
    sourceCanvas: createCanvas(400, 200),
    modelKey: "parseq30",
    box: BOX,
    isVertical: false,
    pad: 2,
    invertDark: false,
    normalizeContrast: false,
    onProgress: () => {},
    env: made.env,
  });
}
const runFloats = (): Promise<Record<string, OrtTensor>> =>
  Promise.resolve({ out: tensor("float32", LOGITS, [1, SEQ_LEN, VOCAB_SIZE]) });
const runIntegers = (): Promise<Record<string, OrtTensor>> =>
  Promise.resolve({ out: tensor("int64", new BigInt64Array(12), [1, 3, 4]) });

describe("runParseqInference", () => {
  it("feeds the line at the model's size, and decodes the output with its shape and the charset", async () => {
    const run = vi
      .fn()
      .mockResolvedValue({ out: tensor("float32", LOGITS, [1, SEQ_LEN, VOCAB_SIZE]) });

    const prediction = await infer({ inputNames: ["images"], outputNames: ["out"], run });

    const feeds = run.mock.calls[0]?.[0];
    expect(Object.keys(feeds)).toEqual(["images"]);
    expect(feeds.images).toMatchObject({ type: "float32", dims: [1, 3, 24, 256] });
    expect(feeds.images.data).toHaveLength(3 * 24 * 256);
    const decoded = decodeParseqLogits(LOGITS, SEQ_LEN, VOCAB_SIZE, CHARSET);
    expect(prediction).toEqual(ok(decoded));
    expect(decoded.text).toHaveLength(SEQ_LEN);
  });

  it("makes its scratch canvas once, and a canvas for each line", async () => {
    const session = { inputNames: ["images"], outputNames: ["out"], run: runFloats };
    const made = createEnv(session);

    await infer(session, made);
    await infer(session, made);

    expect(made.createElement).toHaveBeenCalledTimes(3);
  });

  it("fails when the model names no input or output, or gives an output that is not floats", async () => {
    await expect(infer({ inputNames: [], outputNames: ["out"], run: runIntegers })).rejects.toThrow(
      "入出力定義が不正",
    );
    await expect(
      infer({ inputNames: ["images"], outputNames: [], run: runIntegers }),
    ).rejects.toThrow("入出力定義が不正");
    await expect(
      infer({ inputNames: ["images"], outputNames: ["out"], run: runIntegers }),
    ).rejects.toThrow("推論出力を取得できません");
    await expect(
      infer({ inputNames: ["images"], outputNames: ["other"], run: runIntegers }),
    ).rejects.toThrow("推論出力を取得できません");
  });
});
