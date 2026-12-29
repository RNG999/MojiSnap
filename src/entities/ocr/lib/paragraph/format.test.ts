import { describe, expect, it } from "vitest";
import type { DetectedBox, RecognizedLine } from "../../model/types";
import { formatRecognizedLines } from "./format";

function makeBox(x1: number, y1: number, x2: number, y2: number, className?: string): DetectedBox {
  return {
    x1,
    y1,
    x2,
    y2,
    w: x2 - x1,
    h: y2 - y1,
    cx: (x1 + x2) * 0.5,
    cy: (y1 + y2) * 0.5,
    score: 0.9,
    ...(className ? { className } : {}),
  };
}

describe("formatRecognizedLines", () => {
  it("handles empty, blank-only, and single-line inputs", () => {
    expect(formatRecognizedLines([])).toBe("");
    expect(
      formatRecognizedLines([
        { box: makeBox(0, 0, 100, 20), blockId: 0, isVertical: false, text: "   \u200b  " },
      ]),
    ).toBe("");
    expect(
      formatRecognizedLines([
        { box: makeBox(0, 0, 100, 20), blockId: 0, isVertical: false, text: "単 一 行" },
      ]),
    ).toBe("単一行");
  });

  it("joins wrapped Japanese lines, soft hyphens, and ASCII words with space", () => {
    const lines: RecognizedLine[] = [
      {
        box: makeBox(0, 0, 300, 20),
        blockId: 0,
        isVertical: false,
        text: "日 本 語 の multi-col-",
      },
      { box: makeBox(0, 24, 300, 44), blockId: 0, isVertical: false, text: "umn\u202e hello" },
      { box: makeBox(0, 48, 300, 68), blockId: 0, isVertical: false, text: "world テスト" },
    ];
    expect(formatRecognizedLines(lines)).toBe("日本語の multi-column hello world テスト");
  });

  it("preserves paragraph breaks on bullets, indents, short trailing lines, dialogue, blocks, and non-body classes", () => {
    const lines: RecognizedLine[] = [
      {
        box: makeBox(0, 0, 300, 20, "line_title"),
        blockId: 0,
        isVertical: false,
        text: "見出し",
      },
      { box: makeBox(0, 24, 300, 44), blockId: 0, isVertical: false, text: "本文一行目" },
      { box: makeBox(20, 48, 280, 68), blockId: 0, isVertical: false, text: "字下げ段落。" },
      { box: makeBox(0, 72, 240, 92), blockId: 0, isVertical: false, text: "短い末尾行" },
      { box: makeBox(0, 96, 300, 116), blockId: 0, isVertical: false, text: "次段落の始まり。" },
      { box: makeBox(0, 120, 300, 140), blockId: 0, isVertical: false, text: "「会話の開始」" },
      { box: makeBox(0, 180, 300, 200), blockId: 0, isVertical: false, text: "大ギャップ後" },
      { box: makeBox(0, 204, 300, 224), blockId: 0, isVertical: false, text: "・箇条書き" },
      { box: makeBox(0, 228, 300, 248), blockId: 1, isVertical: false, text: "別ブロック" },
    ];
    expect(formatRecognizedLines(lines)).toBe(
      [
        "見出し",
        "本文一行目",
        "字下げ段落。",
        "短い末尾行",
        "次段落の始まり。",
        "「会話の開始」",
        "大ギャップ後",
        "・箇条書き",
        "別ブロック",
      ].join("\n"),
    );
  });

  it("joins wrapped vertical lines and breaks on vertical indent or large column gap", () => {
    const lines: RecognizedLine[] = [
      { box: makeBox(200, 0, 220, 200), blockId: 0, isVertical: true, text: "縦書きの一行目は" },
      { box: makeBox(172, 0, 192, 200), blockId: 0, isVertical: true, text: "自然に繋がる。" },
      { box: makeBox(144, 24, 164, 200), blockId: 0, isVertical: true, text: "字下げで改段落" },
      { box: makeBox(80, 0, 100, 200), blockId: 0, isVertical: true, text: "広い行間で改段落" },
    ];
    expect(formatRecognizedLines(lines)).toBe(
      "縦書きの一行目は自然に繋がる。\n字下げで改段落\n広い行間で改段落",
    );
  });
});
