import type { DetectedBox } from "../../model/types";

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

export function nms(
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
