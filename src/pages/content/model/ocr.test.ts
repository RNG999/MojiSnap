import { describe, expect, it } from "vitest";
import { asJobId, just, nothing } from "../../../shared/model";
import {
  handleCancelJob,
  handleCancelLatestActiveJob,
  handleRepaintedWithoutExtensionUi,
  handleCopyFallbackFinished,
  handleOcrCaptured,
  handleOcrProgress,
  handleOcrRequestFailed,
  handleOcrReply,
  handleSelectRect,
} from "./ocr";
import { INITIAL_CONTENT_MODEL, INITIAL_OVERLAY_PANEL } from "./state";

const rect = { x: 10, y: 20, width: 100, height: 50 };

describe("content OCR TEA transitions", () => {
  it("runs SelectRect -> RepaintedWithoutExtensionUi (single/queued/overlapsToast) -> OcrCaptured -> OcrProgress", () => {
    const [mSel, cSel] = handleSelectRect(
      { ...INITIAL_CONTENT_MODEL, panel: INITIAL_OVERLAY_PANEL },
      rect,
      true,
    );
    expect(mSel.panel.kind).toBe("closed");
    expect(mSel.toastHiddenForCapture).toBe(true);
    expect(cSel).toEqual([{ kind: "WaitForRepaintWithoutExtensionUi", rect, overlapsToast: true }]);

    // overlapsToast=true defers progress toast until OcrCaptured
    const [mOverlap, cOverlap] = handleRepaintedWithoutExtensionUi(
      mSel,
      asJobId("job-1"),
      rect,
      true,
    );
    expect(mOverlap.toasts).toHaveLength(0);
    expect(cOverlap).toEqual([
      { kind: "CaptureAndRunOcr", jobId: "job-1", rect, writingMode: "auto" },
    ]);

    const [mCap1] = handleOcrCaptured(mOverlap, asJobId("job-1"));
    expect(mCap1.toastHiddenForCapture).toBe(false);
    expect(mCap1.toasts[0]?.message).toBe("OCRを準備中...");
    // Repeated OcrCaptured does not duplicate existing toast
    expect(handleOcrCaptured(mCap1, asJobId("job-1"))[1]).toEqual([]);

    // Second concurrent job shows "待機中..."
    const [m2] = handleRepaintedWithoutExtensionUi(mCap1, asJobId("job-2"), rect, false);
    expect(m2.toasts.find((t) => t.id === "job-2")?.message).toBe("待機中...");

    // OcrCaptured for second overlapped job shows "待機中..."
    const [mOverlap2] = handleRepaintedWithoutExtensionUi(mCap1, asJobId("job-3"), rect, true);
    const [mCap3] = handleOcrCaptured(mOverlap2, asJobId("job-3"));
    expect(mCap3.toasts.find((t) => t.id === "job-3")?.message).toBe("待機中...");

    // Progress updates message and falls back to default when status is empty
    const [mProg] = handleOcrProgress(mCap1, asJobId("job-1"), "", 0.5);
    expect(mProg.toasts[0]?.message).toBe("OCR認識中...");
    // Unknown job ignores progress
    expect(handleOcrProgress(mCap1, asJobId("unknown"), "x", 0.5)).toEqual([mCap1, []]);
  });

  it("handles all OcrReply variants, OcrRequestFailed, and CopyFallbackFinished", () => {
    const [m1] = handleRepaintedWithoutExtensionUi(
      INITIAL_CONTENT_MODEL,
      asJobId("j1"),
      rect,
      false,
    );

    // Ok + copied
    const [mOk] = handleOcrReply(
      m1,
      asJobId("j1"),
      just({ kind: "recognized", text: " 抽出 ", copied: true, thumb: nothing() }),
    );
    expect(mOk.activeJobs["j1"]).toBeUndefined();
    expect(mOk.toasts[0]).toMatchObject({
      kind: "ok",
      message: "コピーしました",
      meta: just("2文字"),
    });

    // Ok + not copied -> CopyTextFallback command
    const [mFallback, cFallback] = handleOcrReply(
      m1,
      asJobId("j1"),
      just({ kind: "recognized", text: "抽出", copied: false, thumb: nothing() }),
    );
    expect(mFallback.activeJobs["j1"]).toBeUndefined();
    expect(cFallback).toEqual([{ kind: "CopyTextFallback", jobId: "j1", text: "抽出" }]);

    // Ok + empty text -> error toast (3000ms)
    const [mEmpty, cEmpty] = handleOcrReply(
      m1,
      asJobId("j1"),
      just({ kind: "recognized", text: "   ", copied: false, thumb: nothing() }),
    );
    expect(mEmpty.toasts[0]).toMatchObject({
      kind: "error",
      message: "テキストを認識できませんでした",
    });
    expect(cEmpty).toContainEqual({
      kind: "DispatchAfter",
      delayMs: 3000,
      scope: "toast:j1",
      msg: { kind: "ToastFadeStarted", id: "j1" },
    });

    // Error / nothing / cancelled responses
    const [mErr] = handleOcrReply(m1, asJobId("j1"), just({ kind: "error", error: "timeout" }));
    expect(mErr.toasts[0]).toMatchObject({ kind: "error", message: "OCR失敗: timeout" });

    const [mNone] = handleOcrReply(m1, asJobId("j1"), nothing());
    expect(mNone.toasts[0]).toMatchObject({ kind: "error", message: "OCR失敗: 不明なエラー" });

    const [mRespCancel] = handleOcrReply(m1, asJobId("j1"), just({ kind: "cancelled" }));
    expect(mRespCancel.toasts[0]?.kind).toBe("cancel");

    // RequestFailed & CopyFallbackFinished (ok & fail)
    const [mRequestFail] = handleOcrRequestFailed(m1, asJobId("j1"), "通信エラー");
    expect(mRequestFail.activeJobs["j1"]).toBeUndefined();
    expect(mRequestFail.toasts[0]).toMatchObject({ kind: "error", message: "通信エラー" });

    const [mFbOk] = handleCopyFallbackFinished(INITIAL_CONTENT_MODEL, asJobId("j1"), true, 5);
    expect(mFbOk.toasts[0]).toMatchObject({ kind: "ok", meta: just("5文字") });
    const [mFbFail, cFbFail] = handleCopyFallbackFinished(
      INITIAL_CONTENT_MODEL,
      asJobId("j1"),
      false,
      5,
    );
    expect(mFbFail.toasts[0]).toMatchObject({
      kind: "error",
      message: "クリップボードへのコピーに失敗しました",
    });
    expect(cFbFail).toContainEqual({
      kind: "DispatchAfter",
      delayMs: 2200,
      scope: "toast:j1",
      msg: { kind: "ToastFadeStarted", id: "j1" },
    });
  });

  it("cancels specific or latest active job, deduplicates cancellation, and suppresses late progress", () => {
    const [m1] = handleRepaintedWithoutExtensionUi(
      INITIAL_CONTENT_MODEL,
      asJobId("job-1"),
      rect,
      false,
    );
    const [m2] = handleRepaintedWithoutExtensionUi(m1, asJobId("job-2"), rect, false);

    // Panel open -> CancelLatestActiveJob is a no-op
    expect(handleCancelLatestActiveJob({ ...m2, panel: INITIAL_OVERLAY_PANEL })).toEqual([
      { ...m2, panel: INITIAL_OVERLAY_PANEL },
      [],
    ]);

    // Cancels latest ("job-2") first
    const [mCancel2, cCancel2] = handleCancelLatestActiveJob(m2);
    expect(mCancel2.activeJobs["job-2"]?.cancelled).toBe(true);
    expect(mCancel2.activeJobs["job-1"]?.cancelled).toBe(false);
    expect(cCancel2).toContainEqual({ kind: "ocr:cancel", jobId: "job-2" });

    // Re-cancelling job-2 is a no-op; late progress is ignored; response shows cancel toast
    expect(handleCancelJob(mCancel2, asJobId("job-2"))).toEqual([mCancel2, []]);
    expect(handleOcrProgress(mCancel2, asJobId("job-2"), "late", 0.9)).toEqual([mCancel2, []]);
    const [mLateOk] = handleOcrReply(
      mCancel2,
      asJobId("job-2"),
      just({ kind: "recognized", text: "late", copied: true, thumb: nothing() }),
    );
    expect(mLateOk.toasts.find((t) => t.id === "job-2")?.kind).toBe("cancel");

    // Cancelling unknown jobId still forwards ocr:cancel to background
    const [, cUnknown] = handleCancelJob(INITIAL_CONTENT_MODEL, asJobId("orphan"));
    expect(cUnknown).toEqual([{ kind: "ocr:cancel", jobId: "orphan" }]);
  });

  it("shows the toasts again and an error when a selection fails before it has a job", () => {
    const [selected] = handleSelectRect(
      { ...INITIAL_CONTENT_MODEL, panel: INITIAL_OVERLAY_PANEL },
      rect,
      true,
    );
    expect(selected.toastHiddenForCapture).toBe(true);
    const [failed] = handleOcrRequestFailed(
      selected,
      asJobId("unstarted"),
      "OCR失敗: handler broke",
    );
    expect(failed.toastHiddenForCapture).toBe(false);
    expect(failed.activeJobs).toEqual({});
    expect(failed.toasts.map(({ id, message }) => ({ id, message }))).toEqual([
      { id: "unstarted", message: "OCR失敗: handler broke" },
    ]);
  });
});
