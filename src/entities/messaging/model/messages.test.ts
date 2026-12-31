import { describe, expect, it } from "vitest";
import { just, nothing } from "../../../shared/model";
import {
  parseBackgroundToContentMsg,
  parseBackgroundToContentResponse,
  parseBackgroundToOffscreenMsg,
  parseBackgroundToOffscreenResponse,
  parseContentToBackgroundMsg,
  parseContentToBackgroundResponse,
  parseOffscreenToBackgroundMsg,
  parseOffscreenToBackgroundResponse,
} from "./messages";

const RECT = { x: 1, y: 2, width: 30, height: 40 };
const CAPTURE = {
  kind: "ocr:capture",
  jobId: "j1",
  rect: RECT,
  scale: { kind: "viewport", size: { width: 800, height: 600 } },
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
      expect(parseContentToBackgroundMsg(msg), JSON.stringify(msg)).toEqual(just(msg));
    }
    const progress = { kind: "ocr:progress", jobId: "j1", status: "s", progress: 0.5 };
    expect(parseBackgroundToContentMsg(progress)).toEqual(just(progress));
    const run = { ...CAPTURE, kind: "ocr:run", target: "offscreen", dataUrl: "data:", tabId: 3 };
    expect(parseBackgroundToOffscreenMsg(run)).toEqual(just(run));
    const report = { ...progress, target: "background", tabId: 3, thumb: nothing() };
    expect(parseOffscreenToBackgroundMsg(report)).toEqual(just(report));
    const withThumb = { ...report, thumb: just("data:image/jpeg;base64,AA==") };
    expect(parseOffscreenToBackgroundMsg(withThumb)).toEqual(just(withThumb));
    for (const thumb of [
      "",
      "data:image/jpeg;base64,AA==",
      just(1),
      just("javascript:alert(1)"),
      just("data:text/html;base64,AA=="),
      undefined,
    ]) {
      expect(parseOffscreenToBackgroundMsg({ ...report, thumb })).toEqual(nothing());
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
      { ...CAPTURE, scale: { kind: "dpr", dpr: 2 } },
      { ...CAPTURE, scale: { kind: "viewport", size: { width: Number.NaN, height: 600 } } },
      { ...CAPTURE, dir: "diagonal" },
    ]) {
      expect(parseContentToBackgroundMsg(raw), JSON.stringify(raw)).toEqual(nothing());
    }
  });

  it("uses the target to keep a broadcast from reaching the wrong page", () => {
    expect(parseBackgroundToOffscreenMsg({ kind: "ocr:warm" })).toEqual(nothing());
    expect(parseBackgroundToOffscreenMsg({ kind: "ocr:warm", target: "background" })).toEqual(
      nothing(),
    );
    expect(parseBackgroundToOffscreenMsg({ kind: "ocr:warm", target: "offscreen" }).kind).toBe(
      "just",
    );
    const report = {
      kind: "ocr:progress",
      jobId: "j",
      tabId: 1,
      status: "s",
      progress: 0,
      thumb: nothing(),
    };
    expect(parseOffscreenToBackgroundMsg({ ...report, target: "offscreen" })).toEqual(nothing());
    expect(parseContentToBackgroundMsg({ ...report, target: "background" })).toEqual(nothing());
  });

  it("rejects an empty job id on every channel", () => {
    expect(parseContentToBackgroundMsg({ kind: "ocr:cancel", jobId: "" })).toEqual(nothing());
    expect(parseContentToBackgroundMsg({ ...CAPTURE, jobId: "" })).toEqual(nothing());
    expect(parseBackgroundToContentMsg({ kind: "ocr:captured", jobId: "" })).toEqual(nothing());
    expect(
      parseBackgroundToOffscreenMsg({ target: "offscreen", kind: "ocr:cancel", jobId: "" }),
    ).toEqual(nothing());
  });

  it("rejects a progress that is not a finite number", () => {
    const progress = { kind: "ocr:progress", jobId: "j1", status: "s" };
    expect(parseBackgroundToContentMsg({ ...progress, progress: "50%" })).toEqual(nothing());
    expect(
      parseBackgroundToContentMsg({ ...progress, progress: Number.POSITIVE_INFINITY }),
    ).toEqual(nothing());
  });
});

describe("runtime response parsing", () => {
  const ACK = { ok: true };
  const OCR_OK = { kind: "ok", text: "t", copied: false, thumb: nothing() };

  it("accepts the response of each kind", () => {
    for (const kind of ["ocr:warm", "clipboard:write", "clips:delete", "clips:clear"] as const) {
      expect(parseContentToBackgroundResponse(kind, ACK), kind).toEqual(just(ACK));
    }
    const cancelled = { ok: true, cancelledCount: 1 };
    expect(parseContentToBackgroundResponse("ocr:cancel", cancelled)).toEqual(just(cancelled));
    for (const response of [
      OCR_OK,
      { ...OCR_OK, thumb: just("data:image/jpeg;base64,AA==") },
      { kind: "cancelled" },
      { kind: "error", error: "e" },
    ]) {
      expect(parseContentToBackgroundResponse("ocr:capture", response)).toEqual(just(response));
      expect(parseBackgroundToOffscreenResponse("ocr:run", response)).toEqual(just(response));
    }

    const toggled = { ok: true, open: false };
    expect(parseBackgroundToContentResponse("ocr:toggle", toggled)).toEqual(just(toggled));
    for (const kind of ["ocr:close", "clipboard:toggle", "ocr:captured", "ocr:progress"] as const) {
      expect(parseBackgroundToContentResponse(kind, ACK), kind).toEqual(just(ACK));
    }
    for (const kind of ["ocr:warm", "ocr:cancel", "clipboard:write"] as const) {
      expect(parseBackgroundToOffscreenResponse(kind, ACK), kind).toEqual(just(ACK));
    }
    expect(parseOffscreenToBackgroundResponse("ocr:progress", ACK)).toEqual(just(ACK));
  });

  it("rejects a missing answer and the response of another kind", () => {
    for (const raw of [undefined, "ok", [], {}, { ok: 1 }, { ok: "true" }]) {
      expect(parseContentToBackgroundResponse("ocr:warm", raw), JSON.stringify(raw)).toEqual(
        nothing(),
      );
      expect(parseBackgroundToContentResponse("ocr:close", raw)).toEqual(nothing());
      expect(parseBackgroundToOffscreenResponse("ocr:cancel", raw)).toEqual(nothing());
      expect(parseOffscreenToBackgroundResponse("ocr:progress", raw)).toEqual(nothing());
    }
    expect(parseContentToBackgroundResponse("ocr:cancel", ACK)).toEqual(nothing());
    expect(
      parseContentToBackgroundResponse("ocr:cancel", { ok: true, cancelledCount: Number.NaN }),
    ).toEqual(nothing());
    expect(parseBackgroundToContentResponse("ocr:toggle", ACK)).toEqual(nothing());
    expect(parseBackgroundToContentResponse("ocr:toggle", { ok: true, open: 1 })).toEqual(
      nothing(),
    );
    for (const raw of [
      ACK,
      { kind: "ok" },
      { ...OCR_OK, text: 1 },
      { ...OCR_OK, copied: "no" },
      { ...OCR_OK, thumb: "" },
      { ...OCR_OK, thumb: just("javascript:alert(1)") },
      { kind: "error" },
      { kind: "other" },
    ]) {
      expect(parseContentToBackgroundResponse("ocr:capture", raw), JSON.stringify(raw)).toEqual(
        nothing(),
      );
      expect(parseBackgroundToOffscreenResponse("ocr:run", raw)).toEqual(nothing());
    }
  });
});
