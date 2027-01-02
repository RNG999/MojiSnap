import { describe, expect, it } from "vitest";
import { just, nothing, type Maybe } from "../../../../shared/model";
import type { DetectedBox, RecognizedLine } from "../../model/types";
import { formatRecognizedLines } from "./format";

function createBox(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  className: Maybe<string> = nothing(),
): DetectedBox {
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
    className,
    firstModel: nothing(),
  };
}

describe("formatRecognizedLines", () => {
  it("handles empty, blank-only, and single-line inputs", () => {
    expect(formatRecognizedLines([])).toBe("");
    expect(
      formatRecognizedLines([
        { box: createBox(0, 0, 100, 20), blockId: 0, isVertical: false, text: "   \u200b  " },
      ]),
    ).toBe("");
    expect(
      formatRecognizedLines([
        { box: createBox(0, 0, 100, 20), blockId: 0, isVertical: false, text: "単 一 行" },
      ]),
    ).toBe("単一行");
  });

  it("joins wrapped Japanese lines, soft hyphens (lowercase only), and ASCII words with space", () => {
    const lines: RecognizedLine[] = [
      {
        box: createBox(0, 0, 300, 20),
        blockId: 0,
        isVertical: false,
        text: "日 本 語 の multi-col-",
      },
      { box: createBox(0, 24, 300, 44), blockId: 0, isVertical: false, text: "umn\u202e hello" },
      { box: createBox(0, 48, 300, 68), blockId: 0, isVertical: false, text: "world- " },
      { box: createBox(0, 72, 300, 92), blockId: 0, isVertical: false, text: "Next テスト" },
      { box: createBox(0, 96, 300, 116), blockId: 0, isVertical: false, text: "abc" },
    ];
    expect(formatRecognizedLines(lines)).toBe("日本語の multi-column hello world-Next テストabc");
  });

  it("does not trigger short-trailing break when blockSpan < 6*charSize, and respects exact margins when wider", () => {
    // Narrow block: blockSpan = 100 < 6 * 20 = 120 -> joins even with trailing margin
    const narrow: RecognizedLine[] = [
      { box: createBox(0, 0, 50, 20), blockId: 0, isVertical: false, text: "短い幅の行。" },
      { box: createBox(0, 24, 100, 44), blockId: 0, isVertical: false, text: "続く行" },
    ];
    expect(formatRecognizedLines(narrow)).toBe("短い幅の行。続く行");

    // Wide block (span=300 >= 120):
    // - sentence end with tiny margin (10 < 17) joins
    // - sentence end with margin 20 (>= 17) breaks
    // - non-sentence-end with margin 30 (< 36) joins
    // - non-sentence-end with margin 40 (>= 36) breaks
    // - dialogue start after full non-sentence line (margin 0 < 16) joins; after margin 20 (>= 16) breaks
    const wide: RecognizedLine[] = [
      { box: createBox(0, 0, 290, 20), blockId: 0, isVertical: false, text: "句点余白小。" },
      { box: createBox(0, 24, 300, 44), blockId: 0, isVertical: false, text: "結合される" },
      { box: createBox(0, 48, 280, 68), blockId: 0, isVertical: false, text: "句点余白大。" },
      { box: createBox(0, 72, 270, 92), blockId: 0, isVertical: false, text: "非句点余白中" },
      { box: createBox(0, 96, 260, 116), blockId: 0, isVertical: false, text: "非句点余白大" },
      { box: createBox(0, 120, 280, 140), blockId: 0, isVertical: false, text: "会話前余白あり" },
      { box: createBox(0, 144, 300, 164), blockId: 0, isVertical: false, text: "「会話開始」" },
    ];
    expect(formatRecognizedLines(wide)).toBe(
      [
        "句点余白小。結合される句点余白大。",
        "非句点余白中非句点余白大",
        "会話前余白あり",
        "「会話開始」",
      ].join("\n"),
    );
  });

  it("preserves breaks on bullets, indents, negative gap, orientation/block/class changes, and dialogue", () => {
    const lines: RecognizedLine[] = [
      {
        box: createBox(0, 0, 300, 20, just("line_title")),
        blockId: 0,
        isVertical: false,
        text: "見出し",
      },
      { box: createBox(0, 24, 300, 44), blockId: 0, isVertical: false, text: "本文一行目" },
      { box: createBox(20, 48, 300, 68), blockId: 0, isVertical: false, text: "字下げ段落" },
      { box: createBox(0, 10, 300, 30), blockId: 0, isVertical: false, text: "逆行ギャップ" },
      { box: createBox(0, 34, 300, 54), blockId: 0, isVertical: false, text: "1. 番号箇条書き" },
      { box: createBox(0, 58, 300, 78), blockId: 0, isVertical: false, text: "・箇条書き" },
      {
        box: createBox(0, 82, 300, 102, just("line_caption")),
        blockId: 0,
        isVertical: false,
        text: "キャプション",
      },
      { box: createBox(0, 106, 20, 206), blockId: 0, isVertical: true, text: "縦混在" },
      { box: createBox(0, 210, 300, 230), blockId: 1, isVertical: false, text: "別ブロック" },
    ];
    expect(formatRecognizedLines(lines)).toBe(
      [
        "見出し",
        "本文一行目",
        "字下げ段落",
        "逆行ギャップ",
        "1. 番号箇条書き",
        "・箇条書き",
        "キャプション",
        "縦混在",
        "別ブロック",
      ].join("\n"),
    );
  });

  it("joins wrapped vertical lines and breaks on vertical indent, short tail, or large column gap", () => {
    const lines: RecognizedLine[] = [
      { box: createBox(200, 0, 220, 200), blockId: 0, isVertical: true, text: "縦書きの一行目は" },
      { box: createBox(172, 0, 192, 160), blockId: 0, isVertical: true, text: "短い末尾で切る" },
      { box: createBox(144, 0, 164, 200), blockId: 0, isVertical: true, text: "次段落は" },
      { box: createBox(116, 24, 136, 200), blockId: 0, isVertical: true, text: "字下げで改段落" },
      { box: createBox(50, 0, 70, 200), blockId: 0, isVertical: true, text: "広い行間で改段落" },
    ];
    expect(formatRecognizedLines(lines)).toBe(
      "縦書きの一行目は短い末尾で切る\n次段落は\n字下げで改段落\n広い行間で改段落",
    );
  });
});
