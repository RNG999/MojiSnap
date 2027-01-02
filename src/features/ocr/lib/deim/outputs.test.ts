import { describe, expect, it } from "vitest";
import { just, nothing } from "../../../../shared/model";
import {
  extractDetectedBoxes,
  pickDeimOutputs,
  type DeimOutputTensor,
  type PickedDeimOutputs,
} from "./outputs";

const labels: DeimOutputTensor = { data: new BigInt64Array([1n]) };
const boxes: DeimOutputTensor = { data: new Float32Array(4) };
const scores: DeimOutputTensor = { data: new Float32Array([0.9]) };

function pickedFrom(
  labelIds: readonly number[],
  corners: readonly number[],
  scoreValues: readonly number[],
): PickedDeimOutputs {
  return {
    labelsTensor: { data: new BigInt64Array(labelIds.map(BigInt)) },
    boxesTensor: { data: new Float32Array(corners) },
    scoresTensor: { data: new Float32Array(scoreValues) },
  };
}

const CLASSES = new Map([
  [0, "line_main"],
  [1, "line_ruby"],
  [2, "figure"],
  [3, "line_of_a_new_kind"],
]);

describe("pickDeimOutputs", () => {
  it("takes the three outputs by the names the pinned detector gives them", () => {
    const charCount: DeimOutputTensor = { data: new BigInt64Array([3n]) };
    expect(pickDeimOutputs({ labels, boxes, scores, char_count: charCount })).toEqual(
      just({ labelsTensor: labels, boxesTensor: boxes, scoresTensor: scores }),
    );
  });

  it("has nothing when one is missing, and guesses none from another name", () => {
    expect(pickDeimOutputs({ labels, boxes })).toEqual(nothing());
    expect(pickDeimOutputs({ labels, scores })).toEqual(nothing());
    expect(pickDeimOutputs({ boxes, scores })).toEqual(nothing());
    expect(pickDeimOutputs({ class_ids: labels, boxes, scores })).toEqual(nothing());
    expect(pickDeimOutputs({ labels, Boxes: boxes, scores })).toEqual(nothing());
    expect(pickDeimOutputs({ labels, boxes, confidence: scores })).toEqual(nothing());
  });
});

describe("extractDetectedBoxes", () => {
  it("builds a box from its corners, with the class name one below the label", () => {
    expect(
      extractDetectedBoxes(pickedFrom([1], [10, 20, 110, 50], [0.5]), CLASSES, 200, 100),
    ).toEqual([
      {
        x1: 10,
        y1: 20,
        x2: 110,
        y2: 50,
        w: 100,
        h: 30,
        cx: 60,
        cy: 35,
        score: 0.5,
        className: just("line_main"),
      },
    ]);
  });

  it("drops a score under 0.35 and keeps one over it", () => {
    const found = extractDetectedBoxes(
      pickedFrom([1, 1], [0, 0, 50, 50, 0, 0, 60, 60], [0.34, 0.36]),
      CLASSES,
      200,
      100,
    );
    expect(found.map((box) => box.x2)).toEqual([60]);
  });

  it("keeps only line classes, and not ruby, when the class names hold a line class", () => {
    const corners = [0, 0, 50, 50];
    const found = extractDetectedBoxes(
      pickedFrom(
        [1, 2, 3, 4, 9],
        [1, 2, 3, 4, 5].flatMap(() => corners),
        [0.9, 0.9, 0.9, 0.9, 0.9],
      ),
      CLASSES,
      200,
      100,
    );
    expect(found.map((box) => box.className)).toEqual([
      just("line_main"),
      just("line_of_a_new_kind"),
    ]);
  });

  it("keeps every class when the class names hold no line class", () => {
    const found = extractDetectedBoxes(
      pickedFrom([1, 5], [0, 0, 50, 50, 0, 0, 50, 50], [0.9, 0.9]),
      new Map([[0, "figure"]]),
      200,
      100,
    );
    expect(found.map((box) => box.className)).toEqual([just("figure"), nothing()]);
  });

  it("clamps a box to the source, and drops one thinner than 6 px after that", () => {
    const found = extractDetectedBoxes(
      pickedFrom([1, 1, 1], [-20, -5, 300, 40, 0, 0, 5, 50, 196, 0, 260, 50], [0.9, 0.9, 0.9]),
      CLASSES,
      200,
      100,
    );
    expect(found.map(({ x1, y1, x2, y2 }) => [x1, y1, x2, y2])).toEqual([[0, 0, 200, 40]]);
  });
});
