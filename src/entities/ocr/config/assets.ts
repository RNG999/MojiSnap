import type { ParseqModelKey } from "../model/types";

const GH_RAW_BASE = "https://raw.githubusercontent.com/ndl-lab/ndlocr-lite/2.0.0/src";
const NDL_ONNX_BASE = "https://lab.ndl.go.jp/dataset/ndlocr-lite/onnx/v2";

export const NDLOCR_ASSETS = {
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
} as const;

export const PARSEQ_LABELS: Record<ParseqModelKey, string> = {
  parseq30: "文字認識モデル(30)",
  parseq50: "文字認識モデル(50)",
  parseq100: "文字認識モデル(100)",
};

export const LINE_CLASS_NAMES = new Set([
  "line_main",
  "line_title",
  "line_caption",
  "line_ad",
  "line_note",
  "line_other",
]);

export const IMAGENET_MEAN = [0.485, 0.456, 0.406] as const;
export const IMAGENET_STD = [0.229, 0.224, 0.225] as const;
