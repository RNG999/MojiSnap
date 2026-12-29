import { describe, expect, it } from "vitest";
import { asJobId, clampRatio, just, nothing, ZERO_RATIO, type Rect } from "../../../shared/model";
import { INITIAL_BACKGROUND_MODEL } from "./state";
import { updateBackground } from "./update";

const rect: Rect = { x: 10, y: 20, width: 100, height: 50 };

describe("Background Mealy updateBackground transitions", () => {
  it("queues first job as preparing and second concurrent job as waiting, ignoring cancelled jobs", () => {
    const j1 = asJobId("j1");
    const j2 = asJobId("j2");
    const j3 = asJobId("j3");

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
    expect(c1).toEqual([
      {
        kind: "SyncRunningJobs",
        jobs: [{ id: j1, status: "OCRを準備中...", progress: ZERO_RATIO, thumb: "" }],
      },
      { kind: "ClearOverlayTab", tabId: 10 },
      {
        kind: "RunCaptureFlow",
        jobId: j1,
        tabId: 10,
        windowId: 1,
        rect,
        dpr: 2,
        dir: "auto",
      },
    ]);

    // Missing tabId or windowId fails fast with ReplyCapture without registering a job
    const [mMissing, cMissing] = updateBackground(INITIAL_BACKGROUND_MODEL, {
      kind: "CaptureRequested",
      jobId: j3,
      tabId: nothing(),
      windowId: just(1),
      rect,
      dpr: 1,
      dir: "auto",
    });
    expect(mMissing).toBe(INITIAL_BACKGROUND_MODEL);
    expect(cMissing).toEqual([
      {
        kind: "ReplyCapture",
        jobId: j3,
        response: { kind: "error", error: "タブ情報を取得できませんでした" },
        clip: nothing(),
      },
    ]);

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

    // Cancel both jobs; a new job should start as "OCRを準備中..." (not waiting)
    const [mCanceled] = updateBackground(m2, {
      kind: "CancelRequested",
      jobId: nothing(),
      senderTabId: nothing(),
    });
    const [m3, c3] = updateBackground(mCanceled, {
      kind: "CaptureRequested",
      jobId: j3,
      tabId: just(30),
      windowId: just(1),
      rect,
      dpr: 1,
      dir: "h",
    });
    expect(m3.jobs[j3]?.status).toBe("OCRを準備中...");
    expect(c3[0]).toEqual({
      kind: "SyncRunningJobs",
      jobs: [{ id: j3, status: "OCRを準備中...", progress: ZERO_RATIO, thumb: "" }],
    });
  });

  it("updates progress, sanitizes thumb, forwards to tab, and ignores unknown or cancelled jobs", () => {
    const j1 = asJobId("j1");
    const unknown = asJobId("unknown");
    expect(
      updateBackground(INITIAL_BACKGROUND_MODEL, {
        kind: "ProgressReported",
        jobId: unknown,
        tabId: just(10),
        status: "解析中",
        progress: 0.5,
        thumb: "",
      }),
    ).toEqual([INITIAL_BACKGROUND_MODEL, []]);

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

    // Cancelled job ignores subsequent progress
    const [mCanceled] = updateBackground(m3, {
      kind: "CancelRequested",
      jobId: just(j1),
      senderTabId: nothing(),
    });
    expect(
      updateBackground(mCanceled, {
        kind: "ProgressReported",
        jobId: j1,
        tabId: just(10),
        status: "late",
        progress: 0.9,
        thumb: "",
      }),
    ).toEqual([mCanceled, []]);
  });

  it("cancels by specific jobId, by senderTabId, or all active jobs, and ignores empty targets", () => {
    const j1 = asJobId("j1");
    const j2 = asJobId("j2");
    const j3 = asJobId("j3");

    expect(
      updateBackground(INITIAL_BACKGROUND_MODEL, {
        kind: "CancelRequested",
        jobId: nothing(),
        senderTabId: nothing(),
      }),
    ).toEqual([INITIAL_BACKGROUND_MODEL, []]);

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
    const [m3] = updateBackground(m2, {
      kind: "CaptureRequested",
      jobId: j3,
      tabId: just(30),
      windowId: just(1),
      rect,
      dpr: 1,
      dir: "auto",
    });

    // Cancel by specific jobId
    const [mById, cById] = updateBackground(m3, {
      kind: "CancelRequested",
      jobId: just(j1),
      senderTabId: just(20),
    });
    expect(mById.jobs[j1]?.cancelled).toBe(true);
    expect(mById.jobs[j2]?.cancelled).toBe(false);
    expect(cById).toContainEqual({ kind: "ForwardCancelToOffscreen", jobId: j1 });
    expect(cById).not.toContainEqual({ kind: "ForwardCancelToOffscreen", jobId: j2 });

    // Cancel by senderTabId leaves jobs on other tabs untouched
    const [mByTab, cByTab] = updateBackground(mById, {
      kind: "CancelRequested",
      jobId: nothing(),
      senderTabId: just(20),
    });
    expect(mByTab.jobs[j2]?.cancelled).toBe(true);
    expect(mByTab.jobs[j3]?.cancelled).toBe(false);
    expect(cByTab).toContainEqual({ kind: "ForwardCancelToOffscreen", jobId: j2 });
    expect(cByTab).not.toContainEqual({ kind: "ForwardCancelToOffscreen", jobId: j3 });

    // Cancel all remaining active jobs
    const [mAll, cAll] = updateBackground(mByTab, {
      kind: "CancelRequested",
      jobId: nothing(),
      senderTabId: nothing(),
    });
    expect(mAll.jobs[j3]?.cancelled).toBe(true);
    expect(cAll).toContainEqual({ kind: "ForwardCancelToOffscreen", jobId: j3 });
  });

  it("replies with clip on non-empty ok, without clip on empty/cancelled/error completion", () => {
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

    // Cancelled response suppresses clip
    const [, cRespCancelled] = updateBackground(m1, {
      kind: "CaptureCompleted",
      jobId: j1,
      response: { kind: "cancelled" },
    });
    expect(cRespCancelled).toContainEqual({
      kind: "ReplyCapture",
      jobId: j1,
      response: { kind: "cancelled" },
      clip: nothing(),
    });

    // Job marked cancelled before ok response still replies cancelled without clip
    const [mCanceled] = updateBackground(m1, {
      kind: "CancelRequested",
      jobId: just(j1),
      senderTabId: nothing(),
    });
    const [mAfterCancel, cAfterCancel] = updateBackground(mCanceled, {
      kind: "CaptureCompleted",
      jobId: j1,
      response: { kind: "ok", text: "late text", copied: true, thumb: "" },
    });
    expect(mAfterCancel.jobs[j1]).toBeUndefined();
    expect(cAfterCancel).toContainEqual({
      kind: "ReplyCapture",
      jobId: j1,
      response: { kind: "cancelled" },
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
