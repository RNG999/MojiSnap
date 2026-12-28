import { describe, expect, it } from "vitest";
import type { DetectedBox, RecognizedLine } from "../../model/types";
import { formatRecognizedLines } from "./paragraph";

function makeBox(x1: number, y1: number, x2: number, y2: number, score = 0.9): DetectedBox {
  return {
    x1,
    y1,
    x2,
    y2,
    w: x2 - x1,
    h: y2 - y1,
    cx: (x1 + x2) * 0.5,
    cy: (y1 + y2) * 0.5,
    score,
  };
}

describe("formatRecognizedLines", () => {
  it("joins soft hyphens, removes stray Japanese spaces, and sanitizes control chars", () => {
    const lines: RecognizedLine[] = [
      {
        box: makeBox(0, 0, 300, 20),
        blockId: 0,
        isVertical: false,
        text: "日 本 語 の multi-col-",
      },
      { box: makeBox(0, 24, 300, 44), blockId: 0, isVertical: false, text: "umn\u202e テスト" },
    ];
    expect(formatRecognizedLines(lines)).toBe("日本語の multi-column テスト");
  });

  it("preserves paragraph breaks on bullet starts and large vertical gaps", () => {
    const lines: RecognizedLine[] = [
      { box: makeBox(0, 0, 300, 20), blockId: 0, isVertical: false, text: "最初の段落。" },
      { box: makeBox(0, 60, 300, 80), blockId: 0, isVertical: false, text: "次の段落。" },
      { box: makeBox(0, 84, 300, 104), blockId: 0, isVertical: false, text: "・箇条書き" },
      { box: makeBox(0, 108, 300, 128), blockId: 0, isVertical: false, text: "・項目2" },
    ];
    expect(formatRecognizedLines(lines)).toBe("最初の段落。\n次の段落。\n・箇条書き\n・項目2");
  });
});
