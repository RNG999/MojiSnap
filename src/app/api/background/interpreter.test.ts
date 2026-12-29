import { afterEach, describe, expect, it, vi } from "vitest";
import { asJobId, just, nothing, toNonEmptyText } from "../../../shared/model";
import { createBackgroundInterpreter } from "./interpreter";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("createBackgroundInterpreter (Handler boundary)", () => {
  it("awaits appendClip storage write before invoking ReplyCapture callback", async () => {
    const order: string[] = [];
    vi.stubGlobal("chrome", {
      storage: {
        local: {
          get: vi.fn(async () => ({})),
          set: vi.fn(async () => {
            order.push("storage.set");
          }),
        },
      },
    });

    const executor = createBackgroundInterpreter();
    const jobId = asJobId("job-order");
    const done = new Promise<void>((resolve) => {
      executor.registerReply(jobId, () => {
        order.push("reply");
        resolve();
      });
    });

    const nonEmpty = toNonEmptyText("認識テキスト");
    expect(nonEmpty.kind).toBe("just");
    if (nonEmpty.kind === "just") {
      executor.execute(
        {
          kind: "ReplyCapture",
          jobId,
          response: { kind: "ok", text: "認識テキスト", copied: true, thumb: "" },
          clip: just({ text: nonEmpty.value, thumb: "" }),
        },
        () => {},
      );
    }

    await done;
    expect(order).toEqual(["storage.set", "reply"]);
  });

  it("dispatches CaptureFailed when captureVisibleTab rejects", async () => {
    vi.stubGlobal("chrome", {
      tabs: {
        captureVisibleTab: vi.fn(async () => {
          throw new Error("capture denied");
        }),
      },
    });

    const executor = createBackgroundInterpreter();
    const jobId = asJobId("job-fail");
    const dispatched = await new Promise<unknown>((resolve) => {
      executor.execute(
        {
          kind: "RunCaptureFlow",
          jobId,
          tabId: just(1),
          windowId: just(1),
          rect: { x: 0, y: 0, width: 100, height: 50 },
          dpr: 1,
          dir: "auto",
        },
        (msg) => resolve(msg),
      );
    });

    expect(dispatched).toEqual({
      kind: "CaptureFailed",
      jobId,
      error: "capture denied",
    });

    const missingTab = await new Promise<unknown>((resolve) => {
      executor.execute(
        {
          kind: "RunCaptureFlow",
          jobId,
          tabId: nothing(),
          windowId: nothing(),
          rect: { x: 0, y: 0, width: 100, height: 50 },
          dpr: 1,
          dir: "auto",
        },
        (msg) => resolve(msg),
      );
    });
    expect(missingTab).toEqual({
      kind: "CaptureCompleted",
      jobId,
      response: { kind: "error", error: "タブ情報を取得できませんでした" },
    });
  });
});
