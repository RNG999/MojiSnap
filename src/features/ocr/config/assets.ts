import type { ModelKey, ParseqModelKey } from "../model/types";

const GH_RAW_BASE = "https://raw.githubusercontent.com/ndl-lab/ndlocr-lite/2.0.0/src";
const NDL_ONNX_BASE = "https://lab.ndl.go.jp/dataset/ndlocr-lite/onnx/v2";

/** The hosts an asset may come from, as a type: a url of another host is not an AssetUrl. */
export type AssetUrl =
  | `https://raw.githubusercontent.com/${string}`
  | `https://lab.ndl.go.jp/${string}`;

export interface OcrAssetSpec {
  readonly file: string;
  readonly urls: readonly AssetUrl[];
  readonly sha256: string;
}

export const ALLOWED_ASSET_HOSTS: ReadonlySet<string> = new Set([
  "raw.githubusercontent.com",
  "lab.ndl.go.jp",
]);

export const NDLOCR_ASSETS = {
  ndlYaml: {
    file: "ndl.yaml",
    urls: [`${GH_RAW_BASE}/config/ndl.yaml`],
    sha256: "0cd4579df29f448b1032e2d60ba3e2c168cae4da5a6b67ce2df52d0db01027a2",
  },
  mojiYaml: {
    file: "NDLmoji.yaml",
    urls: [`${GH_RAW_BASE}/config/NDLmoji.yaml`],
    sha256: "f6ad5a2de444b495155866af811cf1a98309dcae3225db802767ea531a2dc529",
  },
  deim: {
    file: "deim-s-1024x1024-261124.onnx",
    urls: [
      `${GH_RAW_BASE}/model/deim-s-1024x1024-261124.onnx`,
      `${NDL_ONNX_BASE}/deim-s-1024x1024-261124.onnx`,
    ],
    sha256: "f9a41c8453dd687f370bee199fd6d47ecf583cc14f1d839a0b416db39b356e8c",
  },
  parseq30: {
    file: "parseq-ndl-24x256-30-tiny-499epoch-261124.onnx",
    urls: [
      `${GH_RAW_BASE}/model/parseq-ndl-24x256-30-tiny-499epoch-261124.onnx`,
      `${NDL_ONNX_BASE}/parseq-ndl-24x256-30-tiny-499epoch-261124.onnx`,
    ],
    sha256: "063ec5b3201bce79d56c3ad73b5726cf76ec6a82f42e11a89466ae683755296c",
  },
  parseq50: {
    file: "parseq-ndl-24x384-50-tiny-278epoch-261124.onnx",
    urls: [
      `${GH_RAW_BASE}/model/parseq-ndl-24x384-50-tiny-278epoch-261124.onnx`,
      `${NDL_ONNX_BASE}/parseq-ndl-24x384-50-tiny-278epoch-261124.onnx`,
    ],
    sha256: "d3dd9e7733aeff5c9f50687c7da6e8d01915a0bf07cfbefe1d9ac58241c61471",
  },
  parseq100: {
    file: "parseq-ndl-24x768-100-tiny-153epoch-261124.onnx",
    urls: [
      `${GH_RAW_BASE}/model/parseq-ndl-24x768-100-tiny-153epoch-261124.onnx`,
      `${NDL_ONNX_BASE}/parseq-ndl-24x768-100-tiny-153epoch-261124.onnx`,
    ],
    sha256: "06462b0dbd5b0b8508545c8c3d485cf20dbf4ffa652fe145e69c9e7457080602",
  },
} as const satisfies Record<string, OcrAssetSpec>;

/** The input each pinned model declares; ONNX Runtime refuses a tensor of another size. */
export const MODEL_INPUT_SIZE: Readonly<
  Record<ModelKey, { readonly h: number; readonly w: number }>
> = {
  deim: { h: 800, w: 800 },
  parseq30: { h: 24, w: 256 },
  parseq50: { h: 24, w: 384 },
  parseq100: { h: 24, w: 768 },
};

export const PARSEQ_LABELS: Readonly<Record<ParseqModelKey, string>> = {
  parseq30: "文字認識モデル(30)",
  parseq50: "文字認識モデル(50)",
  parseq100: "文字認識モデル(100)",
};

export const LINE_CLASS_NAMES: ReadonlySet<string> = new Set([
  "line_main",
  "line_title",
  "line_caption",
  "line_ad",
  "line_note",
  "line_other",
]);

export const IMAGENET_MEAN = [0.485, 0.456, 0.406] as const;
export const IMAGENET_STD = [0.229, 0.224, 0.225] as const;
