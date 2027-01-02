import { describe, expect, it } from "vitest";
import { just, nothing } from "../../../shared/model";
import {
  parseRequest,
  parseResponse,
  backgroundToContent,
  backgroundToOffscreen,
  contentToBackground,
  offscreenToBackground,
} from "./messages";

const RECT = { x: 1, y: 2, width: 30, height: 40 };
const CAPTURE = {
  kind: "ocr:capture",
  jobId: "j1",
  rect: RECT,
  scale: { kind: "viewport", size: { width: 800, height: 600 } },
  writingMode: "auto",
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
      { kind: "clips:edit", id: "c1", text: "t" },
      { kind: "clips:revertToExtracted", id: "c1" },
      { kind: "clips:clear" },
    ]) {
      expect(parseRequest(contentToBackground, msg), JSON.stringify(msg)).toEqual(just(msg));
    }
    const progress = { kind: "ocr:progress", jobId: "j1", status: "s", progress: 0.5 };
    expect(parseRequest(backgroundToContent, progress)).toEqual(just(progress));
    const run = { ...CAPTURE, kind: "ocr:run", target: "offscreen", dataUrl: "data:", tabId: 3 };
    expect(parseRequest(backgroundToOffscreen, run)).toEqual(just(run));
    const report = { ...progress, target: "background", tabId: 3, thumb: nothing() };
    expect(parseRequest(offscreenToBackground, report)).toEqual(just(report));
    const withThumb = { ...report, thumb: just("data:image/jpeg;base64,AA==") };
    expect(parseRequest(offscreenToBackground, withThumb)).toEqual(just(withThumb));
    for (const thumb of [
      "",
      "data:image/jpeg;base64,AA==",
      just(1),
      just("javascript:alert(1)"),
      just("data:text/html;base64,AA=="),
      undefined,
    ]) {
      expect(parseRequest(offscreenToBackground, { ...report, thumb })).toEqual(nothing());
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
      { ...CAPTURE, writingMode: "diagonal" },
    ]) {
      expect(parseRequest(contentToBackground, raw), JSON.stringify(raw)).toEqual(nothing());
    }
  });

  it("uses the target to keep a broadcast from reaching the wrong page", () => {
    expect(parseRequest(backgroundToOffscreen, { kind: "ocr:warm" })).toEqual(nothing());
    expect(parseRequest(backgroundToOffscreen, { kind: "ocr:warm", target: "background" })).toEqual(
      nothing(),
    );
    expect(
      parseRequest(backgroundToOffscreen, { kind: "ocr:warm", target: "offscreen" }).kind,
    ).toBe("just");
    const report = {
      kind: "ocr:progress",
      jobId: "j",
      tabId: 1,
      status: "s",
      progress: 0,
      thumb: nothing(),
    };
    expect(parseRequest(offscreenToBackground, { ...report, target: "offscreen" })).toEqual(
      nothing(),
    );
    expect(parseRequest(contentToBackground, { ...report, target: "background" })).toEqual(
      nothing(),
    );
  });

  it("rejects an empty job id on every channel", () => {
    expect(parseRequest(contentToBackground, { kind: "ocr:cancel", jobId: "" })).toEqual(nothing());
    expect(parseRequest(contentToBackground, { ...CAPTURE, jobId: "" })).toEqual(nothing());
    expect(parseRequest(backgroundToContent, { kind: "ocr:screenshotTaken", jobId: "" })).toEqual(
      nothing(),
    );
    expect(
      parseRequest(backgroundToOffscreen, { target: "offscreen", kind: "ocr:cancel", jobId: "" }),
    ).toEqual(nothing());
  });

  it("rejects a progress that is not a finite number", () => {
    const progress = { kind: "ocr:progress", jobId: "j1", status: "s" };
    expect(parseRequest(backgroundToContent, { ...progress, progress: "50%" })).toEqual(nothing());
    expect(
      parseRequest(backgroundToContent, { ...progress, progress: Number.POSITIVE_INFINITY }),
    ).toEqual(nothing());
  });
});

describe("runtime response parsing", () => {
  const ACK = { ok: true };
  const OCR_OK = { kind: "recognized", text: "t", copied: false, thumb: nothing() };

  it("accepts the response of each kind", () => {
    for (const kind of [
      "ocr:warm",
      "clipboard:write",
      "clips:delete",
      "clips:edit",
      "clips:revertToExtracted",
      "clips:clear",
    ] as const) {
      expect(parseResponse(contentToBackground, kind, ACK), kind).toEqual(just(ACK));
    }
    const cancelled = { ok: true, cancelledCount: 1 };
    expect(parseResponse(contentToBackground, "ocr:cancel", cancelled)).toEqual(just(cancelled));
    for (const response of [
      OCR_OK,
      { ...OCR_OK, thumb: just("data:image/jpeg;base64,AA==") },
      { kind: "cancelled" },
      { kind: "error", error: "e" },
    ]) {
      expect(parseResponse(contentToBackground, "ocr:capture", response)).toEqual(just(response));
      expect(parseResponse(backgroundToOffscreen, "ocr:run", response)).toEqual(just(response));
    }

    const toggled = { ok: true, open: false };
    expect(parseResponse(backgroundToContent, "overlay:toggle", toggled)).toEqual(just(toggled));
    for (const kind of [
      "overlay:close",
      "clips:toggle",
      "ocr:screenshotTaken",
      "ocr:progress",
    ] as const) {
      expect(parseResponse(backgroundToContent, kind, ACK), kind).toEqual(just(ACK));
    }
    for (const kind of ["ocr:warm", "ocr:cancel", "clipboard:write"] as const) {
      expect(parseResponse(backgroundToOffscreen, kind, ACK), kind).toEqual(just(ACK));
    }
    expect(parseResponse(offscreenToBackground, "ocr:progress", ACK)).toEqual(just(ACK));
  });

  it("rejects a missing response and the response of another kind", () => {
    for (const raw of [undefined, "ok", [], {}, { ok: 1 }, { ok: "true" }]) {
      expect(parseResponse(contentToBackground, "ocr:warm", raw), JSON.stringify(raw)).toEqual(
        nothing(),
      );
      expect(parseResponse(backgroundToContent, "overlay:close", raw)).toEqual(nothing());
      expect(parseResponse(backgroundToOffscreen, "ocr:cancel", raw)).toEqual(nothing());
      expect(parseResponse(offscreenToBackground, "ocr:progress", raw)).toEqual(nothing());
    }
    expect(parseResponse(contentToBackground, "ocr:cancel", ACK)).toEqual(nothing());
    expect(
      parseResponse(contentToBackground, "ocr:cancel", { ok: true, cancelledCount: Number.NaN }),
    ).toEqual(nothing());
    expect(parseResponse(backgroundToContent, "overlay:toggle", ACK)).toEqual(nothing());
    expect(parseResponse(backgroundToContent, "overlay:toggle", { ok: true, open: 1 })).toEqual(
      nothing(),
    );
    for (const raw of [
      ACK,
      { kind: "recognized" },
      { ...OCR_OK, text: 1 },
      { ...OCR_OK, copied: "no" },
      { ...OCR_OK, thumb: "" },
      { ...OCR_OK, thumb: just("javascript:alert(1)") },
      { kind: "error" },
      { kind: "other" },
    ]) {
      expect(parseResponse(contentToBackground, "ocr:capture", raw), JSON.stringify(raw)).toEqual(
        nothing(),
      );
      expect(parseResponse(backgroundToOffscreen, "ocr:run", raw)).toEqual(nothing());
    }
  });
});
