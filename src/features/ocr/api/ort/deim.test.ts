import { describe, expect, it, vi } from "vitest";
import { just, nothing, ok } from "../../../../shared/model";
import { createVocabCache } from "../cache/vocab";
import { createScratchCanvases } from "../image/canvas";
import { detectLines } from "./deim";
import { createSessionCache, type OrtSession, type OrtTensor } from "./session";

/** A canvas whose pixels alternate black and white, so that every box has contrast, unless it is flat. */
function createCanvas(width: number, height: number, flat = false): HTMLCanvasElement {
  const ctx = {
    fillRect: vi.fn(),
    clearRect: vi.fn(),
    drawImage: vi.fn(),
    getImageData: (_x: number, _y: number, w: number, h: number) => ({
      data: new Uint8ClampedArray(w * h * 4).map((_, at) =>
        flat ? 128 : (Math.floor(at / 4) % 2) * 255,
      ),
    }),
  };
  return vi.fn().mockReturnValue({ width, height, getContext: () => ctx })();
}

const tensor = (type: string, data: OrtTensor["data"], dims: readonly number[]): OrtTensor => ({
  type,
  data,
  dims,
});

const OUTPUTS = {
  labels: tensor("int64", new BigInt64Array([2n, 1n]), [1, 2]),
  boxes: tensor("float32", new Float32Array([10, 20, 210, 50, 0, 0, 400, 200]), [1, 2, 4]),
  scores: tensor("float32", new Float32Array([0.9, 0.9]), [1, 2]),
  char_count: tensor("int64", new BigInt64Array([2n, 1n]), [1, 2]),
};

function createEnv(
  session: OrtSession,
  classNames = just(new Map([[1, "line_main"]])),
  flat = false,
) {
  const sessions = createSessionCache();
  sessions.loaded.set("deim", session);
  return {
    sessions,
    vocab: { ...createVocabCache(), classNames },
    scratch: createScratchCanvases(),
    document: { createElement: () => createCanvas(0, 0, flat) },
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
  };
}

const ignoreProgress = (): void => {};

describe("detectLines", () => {
  it("feeds the image at the model's size and the padded source size, and returns the line boxes", async () => {
    const run = vi.fn().mockResolvedValue(OUTPUTS);
    const session = { inputNames: ["images", "orig_target_sizes"], outputNames: [], run };

    const found = await detectLines(
      createCanvas(400, 200),
      false,
      ignoreProgress,
      createEnv(session),
    );

    expect(run).toHaveBeenCalledTimes(1);
    const feeds = run.mock.calls[0]?.[0];
    expect(Object.keys(feeds)).toEqual(["images", "orig_target_sizes"]);
    expect(feeds.images).toMatchObject({ type: "float32", dims: [1, 3, 800, 800] });
    expect(feeds.images.data).toHaveLength(3 * 800 * 800);
    expect(feeds.orig_target_sizes).toEqual(
      tensor("int64", new BigInt64Array([400n, 400n]), [1, 2]),
    );
    expect(found).toMatchObject(
      ok([{ x1: 10, y1: 20, x2: 210, y2: 50, className: just("line_main") }]),
    );
    expect(found.ok && found.value.length).toBe(1);
  });

  it("drops a box whose pixels have no contrast", async () => {
    const session = {
      inputNames: ["images"],
      outputNames: [],
      run: () => Promise.resolve(OUTPUTS),
    };
    const flat = createEnv(session, just(new Map([[1, "line_main"]])), true);
    expect(await detectLines(createCanvas(400, 200), false, ignoreProgress, flat)).toEqual(ok([]));
  });

  it("feeds only the image to a model that takes one input", async () => {
    const run = vi.fn().mockResolvedValue(OUTPUTS);
    await detectLines(
      createCanvas(400, 200),
      false,
      ignoreProgress,
      createEnv({ inputNames: ["images"], outputNames: [], run }),
    );
    expect(Object.keys(run.mock.calls[0]?.[0])).toEqual(["images"]);
  });

  it("finds nothing when the model has no input, an output is missing, or the class names are not loaded", async () => {
    const canvas = createCanvas(400, 200);
    const unused = vi.fn();
    const noInput = { inputNames: [], outputNames: [], run: unused };
    expect(await detectLines(canvas, false, ignoreProgress, createEnv(noInput))).toEqual(ok([]));
    expect(unused).not.toHaveBeenCalled();

    const { scores: _scores, ...withoutScores } = OUTPUTS;
    const partial = {
      inputNames: ["images"],
      outputNames: [],
      run: () => Promise.resolve(withoutScores),
    };
    expect(await detectLines(canvas, false, ignoreProgress, createEnv(partial))).toEqual(ok([]));

    const complete = {
      inputNames: ["images"],
      outputNames: [],
      run: () => Promise.resolve(OUTPUTS),
    };
    expect(
      await detectLines(canvas, false, ignoreProgress, createEnv(complete, nothing())),
    ).toEqual(ok([]));
  });
});
