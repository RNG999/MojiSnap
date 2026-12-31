import { describe, expect, it } from "vitest";
import {
  asJobId,
  clampRatio,
  just,
  nothing,
  toSafeImageDataUrl,
  ZERO_RATIO,
  type Maybe,
  type Rect,
  isNonEmptyRect,
  type NonEmptyRect,
} from "../../../shared/model";
import type { ContentToBackgroundMsg } from "../../../entities/messaging";
import type { BackgroundMsg } from "./msg";
import { INITIAL_BACKGROUND_MODEL } from "./state";
import { updateBackground } from "./update";

function withArea(rect: Rect): NonEmptyRect {
  if (!isNonEmptyRect(rect)) {
    throw new Error("the sample rect must have an area");
  }
  return rect;
}

const rect = withArea({ x: 10, y: 20, width: 100, height: 50 });

function fromContent(msg: ContentToBackgroundMsg, tabId: Maybe<number> = just(1)): BackgroundMsg {
  return { kind: "Content", msg, from: { tabId, windowId: just(1) }, requestId: "r1" };
}

function captureReq(
  jobId: ReturnType<typeof asJobId>,
  tabId: ReturnType<typeof just<number>> | ReturnType<typeof nothing<number>>,
  dir: "auto" | "h" | "v" = "auto",
  width = 800,
) {
  return fromContent(
    {
      kind: "ocr:capture",
      jobId,
      rect,
      scale: { kind: "viewport", size: { width, height: 600 } },
      dir,
    },
    tabId,
  );
}

describe("updateBackground transitions", () => {
  it("queues first job as preparing and second concurrent job as waiting, ignoring cancelled jobs", () => {
    const j1 = asJobId("j1");
    const j2 = asJobId("j2");
    const j3 = asJobId("j3");

    const [m1, c1] = updateBackground(
      INITIAL_BACKGROUND_MODEL,
      captureReq(j1, just(10), "auto", 390),
    );
    expect(m1.jobs[j1]?.status).toBe("OCRを準備中...");
    expect(c1).toEqual([
      {
        kind: "SaveRunningJobs",
        jobs: [{ id: j1, status: "OCRを準備中...", progress: ZERO_RATIO, thumb: nothing() }],
      },
      {
        kind: "RunCaptureFlow",
        jobId: j1,
        tabId: 10,
        windowId: 1,
        rect,
        scale: { kind: "viewport", size: { width: 390, height: 600 } },
        dir: "auto",
      },
    ]);

    // Missing tabId or windowId fails fast with ReplyCapture without registering a job
    const [mMissing, cMissing] = updateBackground(
      INITIAL_BACKGROUND_MODEL,
      captureReq(j3, nothing()),
    );
    expect(mMissing).toBe(INITIAL_BACKGROUND_MODEL);
    expect(cMissing).toEqual([
      {
        kind: "ReplyCapture",
        jobId: j3,
        response: { kind: "error", error: "タブ情報を取得できませんでした" },
        clip: nothing(),
      },
    ]);

    const [m2] = updateBackground(m1, captureReq(j2, just(20), "v"));
    expect(m2.jobs[j2]?.status).toBe("待機中...");

    // Cancel both jobs; a new job should start as "OCRを準備中..." (not waiting)
    const [mCanceledOne] = updateBackground(m2, fromContent({ kind: "ocr:cancel", jobId: j1 }));
    const [mCanceled] = updateBackground(
      mCanceledOne,
      fromContent({ kind: "ocr:cancel", jobId: j2 }),
    );
    const [m3, c3] = updateBackground(mCanceled, captureReq(j3, just(30), "h"));
    expect(m3.jobs[j3]?.status).toBe("OCRを準備中...");
    expect(c3[0]).toEqual({
      kind: "SaveRunningJobs",
      jobs: [{ id: j3, status: "OCRを準備中...", progress: ZERO_RATIO, thumb: nothing() }],
    });
  });

  it("updates progress, keeps the last thumbnail, forwards to tab, and ignores unknown or cancelled jobs", () => {
    const j1 = asJobId("j1");
    const unknown = asJobId("unknown");
    expect(
      updateBackground(INITIAL_BACKGROUND_MODEL, {
        kind: "ProgressReported",
        jobId: unknown,
        tabId: just(10),
        status: "解析中",
        progress: 0.5,
        thumb: nothing(),
      }),
    ).toEqual([INITIAL_BACKGROUND_MODEL, []]);

    const [m1] = updateBackground(INITIAL_BACKGROUND_MODEL, captureReq(j1, just(10)));

    const [m1ThumbEmpty, c1ThumbEmpty] = updateBackground(m1, {
      kind: "ProgressReported",
      jobId: j1,
      tabId: nothing(),
      status: "前処理中",
      progress: 0.2,
      thumb: nothing(),
    });
    expect(m1ThumbEmpty.jobs[j1]?.thumb).toEqual(nothing());
    expect(c1ThumbEmpty).toEqual([
      {
        kind: "SaveRunningJobs",
        jobs: [{ id: j1, status: "前処理中", progress: clampRatio(0.2), thumb: nothing() }],
      },
    ]);

    const validThumb = "data:image/jpeg;base64,AA==";
    const [m2, c2] = updateBackground(m1ThumbEmpty, {
      kind: "ProgressReported",
      jobId: j1,
      tabId: just(10),
      status: "OCR認識中...",
      progress: 0.6,
      thumb: toSafeImageDataUrl(validThumb),
    });
    expect(m2.jobs[j1]?.status).toBe("OCR認識中...");
    expect(m2.jobs[j1]?.progress).toBe(clampRatio(0.6));
    expect(m2.jobs[j1]?.thumb).toEqual(just(validThumb));
    expect(c2).toContainEqual({
      kind: "NotifyTab",
      tabId: 10,
      message: {
        kind: "ocr:progress",
        jobId: j1,
        status: "OCR認識中...",
        progress: clampRatio(0.6),
      },
    });

    const [m3, c3] = updateBackground(m2, {
      kind: "ProgressReported",
      jobId: j1,
      tabId: nothing(),
      status: "解析中",
      progress: 0.8,
      thumb: nothing(),
    });
    expect(m3.jobs[j1]?.thumb).toEqual(just(validThumb));
    expect(c3.some((c) => c.kind === "NotifyTab")).toBe(false);

    // Cancelled job ignores subsequent progress
    const [mCanceled] = updateBackground(m3, fromContent({ kind: "ocr:cancel", jobId: j1 }));
    expect(
      updateBackground(mCanceled, {
        kind: "ProgressReported",
        jobId: j1,
        tabId: just(10),
        status: "late",
        progress: 0.9,
        thumb: nothing(),
      }),
    ).toEqual([mCanceled, []]);
  });

  it("cancels the job with the given id, once, and ignores an unknown id", () => {
    const j1 = asJobId("j1");
    const j2 = asJobId("j2");
    const j3 = asJobId("j3");

    expect(
      updateBackground(INITIAL_BACKGROUND_MODEL, fromContent({ kind: "ocr:cancel", jobId: j1 })),
    ).toEqual([INITIAL_BACKGROUND_MODEL, []]);

    const [m1] = updateBackground(INITIAL_BACKGROUND_MODEL, captureReq(j1, just(10)));
    const [m2] = updateBackground(m1, captureReq(j2, just(20)));
    const [m3] = updateBackground(m2, captureReq(j3, just(30)));

    const [mById, cById] = updateBackground(m3, fromContent({ kind: "ocr:cancel", jobId: j1 }));
    expect(mById.jobs[j1]?.cancelled).toBe(true);
    expect(mById.jobs[j2]?.cancelled).toBe(false);
    expect(mById.jobs[j3]?.cancelled).toBe(false);
    expect(cById).toEqual([
      {
        kind: "SaveRunningJobs",
        jobs: [
          { id: j2, status: "待機中...", progress: ZERO_RATIO, thumb: nothing() },
          { id: j3, status: "待機中...", progress: ZERO_RATIO, thumb: nothing() },
        ],
      },
      { kind: "CancelOcrOffscreen", jobId: j1 },
    ]);

    // Re-cancelling an already-cancelled job is a no-op
    expect(updateBackground(mById, fromContent({ kind: "ocr:cancel", jobId: j1 }))).toEqual([
      mById,
      [],
    ]);
  });

  it("replies with clip on non-empty ok, without clip on empty/cancelled/error completion", () => {
    const j1 = asJobId("j1");
    const j2 = asJobId("j2");
    const [m0] = updateBackground(INITIAL_BACKGROUND_MODEL, captureReq(j1, just(10)));
    const [m1] = updateBackground(m0, captureReq(j2, just(20)));

    const [mOk, cOk] = updateBackground(m1, {
      kind: "CaptureCompleted",
      jobId: j1,
      response: { kind: "ok", text: "  抽出成功  ", copied: true, thumb: nothing() },
    });
    expect(mOk.jobs[j1]).toBeUndefined();
    expect(mOk.jobs[j2]?.id).toBe(j2);
    expect(cOk[0]).toEqual({
      kind: "SaveRunningJobs",
      jobs: [{ id: j2, status: "待機中...", progress: ZERO_RATIO, thumb: nothing() }],
    });
    expect(cOk).toContainEqual({
      kind: "ReplyCapture",
      jobId: j1,
      response: { kind: "ok", text: "  抽出成功  ", copied: true, thumb: nothing() },
      clip: just({ text: "抽出成功", thumb: nothing() }),
    });

    const [, cEmpty] = updateBackground(m1, {
      kind: "CaptureCompleted",
      jobId: j1,
      response: { kind: "ok", text: "   ", copied: false, thumb: nothing() },
    });
    expect(cEmpty).toContainEqual({
      kind: "ReplyCapture",
      jobId: j1,
      response: { kind: "ok", text: "   ", copied: false, thumb: nothing() },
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
    const [mCanceled] = updateBackground(m1, fromContent({ kind: "ocr:cancel", jobId: j1 }));
    const [mAfterCancel, cAfterCancel] = updateBackground(mCanceled, {
      kind: "CaptureCompleted",
      jobId: j1,
      response: { kind: "ok", text: "late text", copied: true, thumb: nothing() },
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
    expect(mFail.jobs[j2]?.id).toBe(j2);
    expect(cFail[0]).toEqual({
      kind: "SaveRunningJobs",
      jobs: [{ id: j2, status: "待機中...", progress: ZERO_RATIO, thumb: nothing() }],
    });
    expect(cFail).toContainEqual({
      kind: "ReplyCapture",
      jobId: j1,
      response: { kind: "error", error: "network error" },
      clip: nothing(),
    });
  });

  it("remembers the tab whose overlay is open, and forgets it when that tab starts a capture", () => {
    const tab = just({ id: 10, url: just("https://example.com") });
    const [asked, toggle] = updateBackground(INITIAL_BACKGROUND_MODEL, {
      kind: "OcrToggleRequested",
      tab,
    });
    expect(asked).toEqual(INITIAL_BACKGROUND_MODEL);
    expect(toggle).toEqual([{ kind: "ToggleOcrOverlay", tab, previous: nothing() }]);

    const [open] = updateBackground(asked, { kind: "OverlayToggled", tabId: 10, open: true });
    expect(open.overlayTabId).toEqual(just(10));
    const [, again] = updateBackground(open, { kind: "OcrToggleRequested", tab });
    expect(again).toEqual([{ kind: "ToggleOcrOverlay", tab, previous: just(10) }]);

    const [elsewhere] = updateBackground(open, captureReq(asJobId("job-a"), just(11)));
    expect(elsewhere.overlayTabId).toEqual(just(10));
    const [captured] = updateBackground(open, captureReq(asJobId("job-b"), just(10)));
    expect(captured.overlayTabId).toEqual(nothing());

    const [closed] = updateBackground(open, { kind: "OverlayToggled", tabId: 10, open: false });
    expect(closed.overlayTabId).toEqual(nothing());
  });
});
