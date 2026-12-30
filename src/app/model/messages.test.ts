import { describe, expect, it } from "vitest";
import { just, nothing } from "../../shared/model";
import {
  parseBgToContentMsg,
  parseBgToOffscreenMsg,
  parseContentToBgMsg,
  parseOffscreenToBgMsg,
} from "./messages";

const RECT = { x: 1, y: 2, width: 30, height: 40 };
const CAPTURE = {
  kind: "ocr:capture",
  jobId: "j1",
  rect: RECT,
  scale: { kind: "dpr", dpr: 2 },
  dir: "auto",
};

describe("runtime message parsing", () => {
  it("accepts every well-formed message of its channel", () => {
    for (const msg of [
      { kind: "ocr:warm" },
      { kind: "ocr:cancel", jobId: "j1" },
      CAPTURE,
      { ...CAPTURE, scale: { kind: "viewport", size: { width: 800, height: 600 } } },
      { kind: "clipboard:write", text: "a" },
      { kind: "clips:delete", id: "c1" },
      { kind: "clips:clear" },
    ]) {
      expect(parseContentToBgMsg(msg), JSON.stringify(msg)).toEqual(just(msg));
    }
    const progress = { kind: "ocr:progress", jobId: "j1", status: "s", progress: 0.5 };
    expect(parseBgToContentMsg(progress)).toEqual(just(progress));
    const run = { ...CAPTURE, kind: "ocr:run", target: "offscreen", dataUrl: "data:", tabId: 3 };
    expect(parseBgToOffscreenMsg(run)).toEqual(just(run));
    const report = { ...progress, target: "background", tabId: 3, thumb: nothing() };
    expect(parseOffscreenToBgMsg(report)).toEqual(just(report));
    const withThumb = { ...report, thumb: just("data:image/jpeg;base64,AA==") };
    expect(parseOffscreenToBgMsg(withThumb)).toEqual(just(withThumb));
    for (const thumb of ["", "data:image/jpeg;base64,AA==", just(1), undefined]) {
      expect(parseOffscreenToBgMsg({ ...report, thumb })).toEqual(nothing());
    }
  });

  it("rejects what is not a message of its channel", () => {
    for (const raw of [
      undefined,
      "ocr:warm",
      [],
      {},
      { kind: 1 },
      { kind: "unknown" },
      { kind: "toString" },
      { type: "ocr:warm" },
      { kind: "ocr:cancel" },
      { kind: "ocr:cancel", jobId: 1 },
      { ...CAPTURE, rect: { ...RECT, width: "30" } },
      { ...CAPTURE, scale: { kind: "zoom" } },
      { ...CAPTURE, scale: { kind: "dpr", dpr: Number.NaN } },
      { ...CAPTURE, dir: "diagonal" },
    ]) {
      expect(parseContentToBgMsg(raw), JSON.stringify(raw)).toEqual(nothing());
    }
  });

  it("uses the target to keep a broadcast from reaching the wrong page", () => {
    expect(parseBgToOffscreenMsg({ kind: "ocr:warm" })).toEqual(nothing());
    expect(parseBgToOffscreenMsg({ kind: "ocr:warm", target: "background" })).toEqual(nothing());
    expect(parseBgToOffscreenMsg({ kind: "ocr:warm", target: "offscreen" }).kind).toBe("just");
    const report = {
      kind: "ocr:progress",
      jobId: "j",
      tabId: 1,
      status: "s",
      progress: 0,
      thumb: nothing(),
    };
    expect(parseOffscreenToBgMsg({ ...report, target: "offscreen" })).toEqual(nothing());
    expect(parseContentToBgMsg({ ...report, target: "background" })).toEqual(nothing());
  });

  it("rejects a progress that is not a finite number", () => {
    const progress = { kind: "ocr:progress", jobId: "j1", status: "s" };
    expect(parseBgToContentMsg({ ...progress, progress: "50%" })).toEqual(nothing());
    expect(parseBgToContentMsg({ ...progress, progress: Number.POSITIVE_INFINITY })).toEqual(
      nothing(),
    );
  });
});
