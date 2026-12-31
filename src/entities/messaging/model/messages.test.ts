import { describe, expect, it } from "vitest";
import { just, nothing } from "../../../shared/model";
import {
  parseBgToContentMsg,
  parseBgToContentResponse,
  parseBgToOffscreenMsg,
  parseBgToOffscreenResponse,
  parseContentToBgMsg,
  parseContentToBgResponse,
  parseOffscreenToBgMsg,
  parseOffscreenToBgResponse,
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
    for (const thumb of [
      "",
      "data:image/jpeg;base64,AA==",
      just(1),
      just("javascript:alert(1)"),
      just("data:text/html;base64,AA=="),
      undefined,
    ]) {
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
      { ...CAPTURE, scale: { kind: "dpr", dpr: 2 } },
      { ...CAPTURE, scale: { kind: "viewport", size: { width: Number.NaN, height: 600 } } },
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

  it("rejects an empty job id on every channel", () => {
    expect(parseContentToBgMsg({ kind: "ocr:cancel", jobId: "" })).toEqual(nothing());
    expect(parseContentToBgMsg({ ...CAPTURE, jobId: "" })).toEqual(nothing());
    expect(parseBgToContentMsg({ kind: "ocr:captured", jobId: "" })).toEqual(nothing());
    expect(parseBgToOffscreenMsg({ target: "offscreen", kind: "ocr:cancel", jobId: "" })).toEqual(
      nothing(),
    );
  });

  it("rejects a progress that is not a finite number", () => {
    const progress = { kind: "ocr:progress", jobId: "j1", status: "s" };
    expect(parseBgToContentMsg({ ...progress, progress: "50%" })).toEqual(nothing());
    expect(parseBgToContentMsg({ ...progress, progress: Number.POSITIVE_INFINITY })).toEqual(
      nothing(),
    );
  });
});

describe("runtime response parsing", () => {
  const ACK = { ok: true };
  const OCR_OK = { kind: "ok", text: "t", copied: false, thumb: nothing() };

  it("accepts the response of each kind", () => {
    for (const kind of ["ocr:warm", "clipboard:write", "clips:delete", "clips:clear"] as const) {
      expect(parseContentToBgResponse(kind, ACK), kind).toEqual(just(ACK));
    }
    const cancelled = { ok: true, cancelledCount: 1 };
    expect(parseContentToBgResponse("ocr:cancel", cancelled)).toEqual(just(cancelled));
    for (const response of [
      OCR_OK,
      { ...OCR_OK, thumb: just("data:image/jpeg;base64,AA==") },
      { kind: "cancelled" },
      { kind: "error", error: "e" },
    ]) {
      expect(parseContentToBgResponse("ocr:capture", response)).toEqual(just(response));
      expect(parseBgToOffscreenResponse("ocr:run", response)).toEqual(just(response));
    }

    const toggled = { ok: true, open: false };
    expect(parseBgToContentResponse("ocr:toggle", toggled)).toEqual(just(toggled));
    for (const kind of ["ocr:close", "clipboard:toggle", "ocr:captured", "ocr:progress"] as const) {
      expect(parseBgToContentResponse(kind, ACK), kind).toEqual(just(ACK));
    }
    for (const kind of ["ocr:warm", "ocr:cancel", "clipboard:write"] as const) {
      expect(parseBgToOffscreenResponse(kind, ACK), kind).toEqual(just(ACK));
    }
    expect(parseOffscreenToBgResponse("ocr:progress", ACK)).toEqual(just(ACK));
  });

  it("rejects a missing answer and the response of another kind", () => {
    for (const raw of [undefined, "ok", [], {}, { ok: 1 }, { ok: "true" }]) {
      expect(parseContentToBgResponse("ocr:warm", raw), JSON.stringify(raw)).toEqual(nothing());
      expect(parseBgToContentResponse("ocr:close", raw)).toEqual(nothing());
      expect(parseBgToOffscreenResponse("ocr:cancel", raw)).toEqual(nothing());
      expect(parseOffscreenToBgResponse("ocr:progress", raw)).toEqual(nothing());
    }
    expect(parseContentToBgResponse("ocr:cancel", ACK)).toEqual(nothing());
    expect(
      parseContentToBgResponse("ocr:cancel", { ok: true, cancelledCount: Number.NaN }),
    ).toEqual(nothing());
    expect(parseBgToContentResponse("ocr:toggle", ACK)).toEqual(nothing());
    expect(parseBgToContentResponse("ocr:toggle", { ok: true, open: 1 })).toEqual(nothing());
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
      expect(parseContentToBgResponse("ocr:capture", raw), JSON.stringify(raw)).toEqual(nothing());
      expect(parseBgToOffscreenResponse("ocr:run", raw)).toEqual(nothing());
    }
  });
});
