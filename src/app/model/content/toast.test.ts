import { describe, expect, it } from "vitest";
import { INITIAL_CONTENT_MODEL } from "./state";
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
  it("upserts progress, ok, cancel, and error toasts with expected timer commands", () => {
    const [m1, c1] = showProgressToast(INITIAL_CONTENT_MODEL, {
      id: "j1",
      message: "OCR認識中...",
      progress: 0.5,
    });
    expect(m1.toasts).toHaveLength(1);
    expect(c1).toEqual([{ kind: "CancelToastTimers", id: "j1" }]);

    const [m2, c2] = showOkToast(m1, { id: "j1", message: "コピーしました" });
    expect(m2.toasts).toHaveLength(1);
    expect(m2.toasts[0]?.kind).toBe("ok");
    expect(c2.some((c) => c.kind === "ScheduleToastFade")).toBe(true);

    const [m3] = showCancelToast(m2, "j1");
    expect(m3.toasts[0]?.kind).toBe("cancel");

    const [m4] = showErrorToast(m3, { id: "j1", message: "失敗" });
    expect(m4.toasts[0]?.kind).toBe("error");
  });

  it("handles fade, remove, and clickOkToast opening clipboard", () => {
    const [m1] = showOkToast(INITIAL_CONTENT_MODEL, { id: "j2", message: "完了" });
    const [m2, c2] = fadeToast(m1, "j2");
    expect(m2.toasts[0]?.leaving).toBe(true);
    expect(c2).toEqual([{ kind: "ScheduleToastRemove", id: "j2", delayMs: 170 }]);

    const [m3] = clickOkToast(m2, "j2");
    expect(m3.panel.kind).toBe("clipboard");
    expect(m3.toasts).toHaveLength(0);

    const [m4] = removeToast(m1, "j2");
    expect(m4.toasts).toHaveLength(0);
  });
});
