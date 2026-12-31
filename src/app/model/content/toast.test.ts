import { describe, expect, it } from "vitest";
import { clampRatio, just, nothing } from "../../../shared/model";
import { INITIAL_CONTENT_MODEL, type ContentModel } from "./state";
import {
  clickOkToast,
  fadeToast,
  removeToast,
  showCancelToast,
  showErrorToast,
  showOkToast,
  showProgressToast,
} from "./toast";

describe("content toast transitions", () => {
  it("upserts progress, ok, cancel, and error toasts with exact properties and timer commands", () => {
    const activeModel: ContentModel = {
      ...INITIAL_CONTENT_MODEL,
      activeJobs: { j1: { cancelled: false }, j2: { cancelled: true } },
    };

    const [m1, c1] = showProgressToast(activeModel, {
      id: "j1",
      message: "OCR認識中...",
      progress: 0.5,
      meta: just("1/3"),
    });
    expect(m1.toasts).toEqual([
      {
        kind: "progress",
        id: "j1",
        message: "OCR認識中...",
        progress: clampRatio(0.5),
        meta: just("1/3"),
        cancellable: true,
        leaving: false,
      },
    ]);
    expect(c1).toEqual([{ kind: "CancelSleeps", scope: "toast:j1" }]);

    // Cancelled job progress toast is not cancellable
    const [m1b] = showProgressToast(m1, { id: "j2", message: "キャンセル中...", progress: 0 });
    expect(m1b.toasts).toHaveLength(2);
    expect(m1b.toasts[1]).toMatchObject({ id: "j2", cancellable: false, meta: nothing() });

    // Upsert replaces matching id while preserving sibling toast
    const [m2, c2] = showOkToast(m1b, {
      id: "j1",
      message: "コピーしました",
      meta: just("10文字"),
    });
    expect(m2.toasts).toHaveLength(2);
    expect(m2.toasts[0]).toEqual({
      kind: "ok",
      id: "j1",
      message: "コピーしました",
      meta: just("10文字"),
      leaving: false,
    });
    expect(c2).toEqual([
      { kind: "CancelSleeps", scope: "toast:j1" },
      {
        kind: "DispatchAfter",
        delayMs: 2200,
        scope: "toast:j1",
        msg: { kind: "ToastFadeStarted", id: "j1" },
      },
    ]);

    const [m3, c3] = showCancelToast(m2, "j1");
    expect(m3.toasts[0]).toEqual({
      kind: "cancel",
      id: "j1",
      message: "キャンセルしました",
      leaving: false,
    });
    expect(c3).toEqual([
      { kind: "CancelSleeps", scope: "toast:j1" },
      {
        kind: "DispatchAfter",
        delayMs: 1400,
        scope: "toast:j1",
        msg: { kind: "ToastFadeStarted", id: "j1" },
      },
    ]);

    const [m4, c4] = showErrorToast(m3, { id: "j1", message: "失敗" });
    expect(m4.toasts[0]).toEqual({ kind: "error", id: "j1", message: "失敗", leaving: false });
    expect(c4).toEqual([
      { kind: "CancelSleeps", scope: "toast:j1" },
      {
        kind: "DispatchAfter",
        delayMs: 4000,
        scope: "toast:j1",
        msg: { kind: "ToastFadeStarted", id: "j1" },
      },
    ]);
  });

  it("handles fade, remove, and clickOkToast for matching id without disturbing other toasts", () => {
    const [m1] = showOkToast(INITIAL_CONTENT_MODEL, { id: "j1", message: "完了1" });
    const [m2] = showOkToast(m1, { id: "j2", message: "完了2" });

    const [mFaded, cFade] = fadeToast(m2, "j1");
    expect(mFaded.toasts[0]?.leaving).toBe(true);
    expect(mFaded.toasts[1]?.leaving).toBe(false);
    expect(cFade).toEqual([
      {
        kind: "DispatchAfter",
        delayMs: 170,
        scope: "toast:j1",
        msg: { kind: "ToastRemoved", id: "j1" },
      },
    ]);

    const [mClicked, cClick] = clickOkToast(mFaded, "j1");
    expect(mClicked.panel.kind).toBe("clipboard");
    expect(mClicked.toasts.map((t) => t.id)).toEqual(["j2"]);
    expect(cClick).toEqual([{ kind: "CancelSleeps", scope: "toast:j1" }]);

    const [mRemoved, cRem] = removeToast(m2, "j2");
    expect(mRemoved.toasts.map((t) => t.id)).toEqual(["j1"]);
    expect(cRem).toEqual([{ kind: "CancelSleeps", scope: "toast:j2" }]);
  });
});
