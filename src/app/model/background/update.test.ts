import { describe, expect, it } from "vitest";
import { asJobId, clampRatio, just, nothing, type Rect } from "../../../shared/model";
import { INITIAL_BACKGROUND_MODEL } from "./state";
import { updateBackground } from "./update";

const rect: Rect = { x: 10, y: 20, width: 100, height: 50 };

describe("Background Mealy updateBackground transitions", () => {
  it("queues first job as preparing and second concurrent job as waiting", () => {
    const j1 = asJobId("j1");
    const j2 = asJobId("j2");

    const [m1, c1] = updateBackground(INITIAL_BACKGROUND_MODEL, {
      kind: "CaptureRequested",
      jobId: j1,
      tabId: just(10),
      windowId: just(1),
      rect,
      dpr: 2,
      dir: "auto",
    });
    expect(m1.jobs[j1]?.status).toBe("OCRを準備中...");
    expect(c1.map((c) => c.kind)).toEqual(["SyncRunningJobs", "ClearOverlayTab", "RunCaptureFlow"]);

    const [m2] = updateBackground(m1, {
      kind: "CaptureRequested",
      jobId: j2,
      tabId: just(20),
      windowId: just(1),
      rect,
      dpr: 1,
      dir: "v",
    });
    expect(m2.jobs[j2]?.status).toBe("待機中...");
  });

  it("updates progress, sanitizes thumb, forwards to tab, and falls back to default status", () => {
    const j1 = asJobId("j1");
    const [m1] = updateBackground(INITIAL_BACKGROUND_MODEL, {
      kind: "CaptureRequested",
      jobId: j1,
      tabId: just(10),
      windowId: just(1),
      rect,
      dpr: 1,
      dir: "auto",
    });

    const validThumb = "data:image/jpeg;base64,AA==";
    const [m2, c2] = updateBackground(m1, {
      kind: "ProgressReported",
      jobId: j1,
      tabId: just(10),
      status: "",
      progress: 0.6,
      thumb: validThumb,
    });
    expect(m2.jobs[j1]?.status).toBe("OCR認識中...");
    expect(m2.jobs[j1]?.progress).toBe(clampRatio(0.6));
    expect(m2.jobs[j1]?.thumb).toBe(validThumb);
    expect(c2).toContainEqual({
      kind: "ForwardProgressToTab",
      tabId: 10,
      jobId: j1,
      status: "OCR認識中...",
      progress: clampRatio(0.6),
    });

    const [m3, c3] = updateBackground(m2, {
      kind: "ProgressReported",
      jobId: j1,
      tabId: nothing(),
      status: "解析中",
      progress: 0.8,
      thumb: "javascript:alert(1)",
    });
    expect(m3.jobs[j1]?.thumb).toBe(validThumb);
    expect(c3.some((c) => c.kind === "ForwardProgressToTab")).toBe(false);
  });

  it("cancels by specific jobId, by senderTabId, or all active jobs", () => {
    const j1 = asJobId("j1");
    const j2 = asJobId("j2");
    const [m1] = updateBackground(INITIAL_BACKGROUND_MODEL, {
      kind: "CaptureRequested",
      jobId: j1,
      tabId: just(10),
      windowId: just(1),
      rect,
      dpr: 1,
      dir: "auto",
    });
    const [m2] = updateBackground(m1, {
      kind: "CaptureRequested",
      jobId: j2,
      tabId: just(20),
      windowId: just(1),
      rect,
      dpr: 1,
      dir: "auto",
    });

    const [m3, c3] = updateBackground(m2, {
      kind: "CancelRequested",
      jobId: nothing(),
      senderTabId: just(10),
    });
    expect(m3.jobs[j1]?.cancelled).toBe(true);
    expect(m3.jobs[j2]?.cancelled).toBe(false);
    expect(c3).toContainEqual({ kind: "ForwardCancelToOffscreen", jobId: j1 });
    expect(c3).not.toContainEqual({ kind: "ForwardCancelToOffscreen", jobId: j2 });

    const [m4, c4] = updateBackground(m3, {
      kind: "CancelRequested",
      jobId: nothing(),
      senderTabId: nothing(),
    });
    expect(m4.jobs[j2]?.cancelled).toBe(true);
    expect(c4).toContainEqual({ kind: "ForwardCancelToOffscreen", jobId: j2 });
  });

  it("replies with clip on non-empty ok completion and without clip on empty/error completion", () => {
    const j1 = asJobId("j1");
    const [m1] = updateBackground(INITIAL_BACKGROUND_MODEL, {
      kind: "CaptureRequested",
      jobId: j1,
      tabId: just(10),
      windowId: just(1),
      rect,
      dpr: 1,
      dir: "auto",
    });

    const [mOk, cOk] = updateBackground(m1, {
      kind: "CaptureCompleted",
      jobId: j1,
      response: { kind: "ok", text: "  抽出成功  ", copied: true, thumb: "" },
    });
    expect(mOk.jobs[j1]).toBeUndefined();
    expect(cOk).toContainEqual({
      kind: "ReplyCapture",
      jobId: j1,
      response: { kind: "ok", text: "  抽出成功  ", copied: true, thumb: "" },
      clip: just({ text: "抽出成功", thumb: "" }),
    });

    const [, cEmpty] = updateBackground(m1, {
      kind: "CaptureCompleted",
      jobId: j1,
      response: { kind: "ok", text: "   ", copied: false, thumb: "" },
    });
    expect(cEmpty).toContainEqual({
      kind: "ReplyCapture",
      jobId: j1,
      response: { kind: "ok", text: "   ", copied: false, thumb: "" },
      clip: nothing(),
    });

    const [mFail, cFail] = updateBackground(m1, {
      kind: "CaptureFailed",
      jobId: j1,
      error: "network error",
    });
    expect(mFail.jobs[j1]).toBeUndefined();
    expect(cFail).toContainEqual({
      kind: "ReplyCapture",
      jobId: j1,
      response: { kind: "error", error: "network error" },
      clip: nothing(),
    });
  });
});
