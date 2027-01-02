import { describe, expect, it } from "vitest";
import { just, nothing } from "../../../../shared/model";
import {
  extractDetectedBoxes,
  pickDeimOutputs,
  type DeimOutputTensor,
  type PickedDeimOutputs,
} from "./outputs";

const labels: DeimOutputTensor = { data: new BigInt64Array([1n]), dims: [1, 1], type: "int64" };
const boxes: DeimOutputTensor = { data: new Float32Array(4), dims: [1, 1, 4], type: "float32" };
const scores: DeimOutputTensor = { data: new Float32Array([0.9]), dims: [1, 1], type: "float32" };
const picked = just({ labelsTensor: labels, boxesTensor: boxes, scoresTensor: scores });

function pickedFrom(
  labelIds: readonly number[],
  corners: readonly number[],
  scoreValues: readonly number[],
): PickedDeimOutputs {
  return {
    labelsTensor: { data: new Int32Array(labelIds), dims: [1, labelIds.length], type: "int32" },
    boxesTensor: {
      data: new Float32Array(corners),
      dims: [1, labelIds.length, 4],
      type: "float32",
    },
    scoresTensor: {
      data: new Float32Array(scoreValues),
      dims: [1, labelIds.length],
      type: "float32",
    },
  };
}

const CLASSES = new Map([
  [0, "line_main"],
  [1, "line_ruby"],
  [2, "figure"],
  [3, "line_of_a_new_kind"],
]);

describe("pickDeimOutputs", () => {
  it("tells the three outputs apart by their names, in any case and order", () => {
    expect(
      pickDeimOutputs(["pred_scores", "Pred_Boxes", "labels"], {
        pred_scores: scores,
        Pred_Boxes: boxes,
        labels,
      }),
    ).toEqual(picked);
    expect(
      pickDeimOutputs(["class_ids", "bbox", "confidence"], {
        class_ids: labels,
        bbox: boxes,
        confidence: scores,
      }),
    ).toEqual(picked);
  });

  it("goes by the name even where the shape and the element type would say otherwise", () => {
    const floatLabels = { ...scores, data: new Float32Array([1]) };
    expect(
      pickDeimOutputs(["CLASS_IDS", "boxes", "scores"], { CLASS_IDS: floatLabels, boxes, scores }),
    ).toEqual(just({ labelsTensor: floatLabels, boxesTensor: boxes, scoresTensor: scores }));

    const fourScores = { ...scores, data: new Float32Array(4), dims: [1, 4] };
    expect(
      pickDeimOutputs(["conf", "a", "labels"], { conf: fourScores, a: boxes, labels }),
    ).toEqual(just({ labelsTensor: labels, boxesTensor: boxes, scoresTensor: fourScores }));
  });

  it("falls back to the shape and the element type when the names say nothing", () => {
    expect(pickDeimOutputs(["a", "b", "c"], { a: scores, b: labels, c: boxes })).toEqual(picked);
    const int32Labels = { ...labels, data: new Int32Array([1]), type: "int32" };
    expect(pickDeimOutputs(["a", "b", "c"], { a: int32Labels, b: boxes, c: scores })).toEqual(
      just({ labelsTensor: int32Labels, boxesTensor: boxes, scoresTensor: scores }),
    );
  });

  it("keeps what a name decided, and fills only what is still missing by shape", () => {
    const boxesNamedScores = { ...boxes };
    expect(
      pickDeimOutputs(["scores", "a", "b"], { scores: boxesNamedScores, a: boxes, b: labels }),
    ).toEqual(just({ labelsTensor: labels, boxesTensor: boxes, scoresTensor: boxesNamedScores }));
  });

  it("does not use one output for two of the three", () => {
    expect(pickDeimOutputs(["labels", "boxes"], { labels, boxes })).toEqual(nothing());
    expect(pickDeimOutputs(["scores", "boxes"], { scores, boxes })).toEqual(nothing());
  });

  it("has nothing when an output is missing or was not produced", () => {
    expect(pickDeimOutputs(["labels", "scores"], { labels, scores })).toEqual(nothing());
    expect(pickDeimOutputs(["labels", "boxes", "scores"], { labels, scores })).toEqual(nothing());
    expect(pickDeimOutputs([], { labels, boxes, scores })).toEqual(nothing());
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

  it("reads labels given as 64-bit integers", () => {
    const int64 = {
      ...pickedFrom([0], [0, 0, 50, 50], [0.9]),
      labelsTensor: { data: new BigInt64Array([4n]), dims: [1, 1], type: "int64" },
    };
    expect(extractDetectedBoxes(int64, CLASSES, 200, 100).map((box) => box.className)).toEqual([
      just("line_of_a_new_kind"),
    ]);
  });
});
