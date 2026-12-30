import { afterEach, describe, expect, it, vi } from "vitest";
import {
  asJobId,
  just,
  nothing,
  toNonEmptyText,
  isNonEmptyRect,
  type NonEmptyRect,
  type Rect,
} from "../../../shared/model";
import { createBackgroundInterpreter } from "./interpreter";

function withArea(rect: Rect): NonEmptyRect {
  if (!isNonEmptyRect(rect)) {
    throw new Error("the sample rect must have an area");
  }
  return rect;
}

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
      executor.interpreter.ReplyCapture(
        {
          kind: "ReplyCapture",
          jobId,
          response: { kind: "ok", text: "認識テキスト", copied: true, thumb: nothing() },
          clip: just({ text: nonEmpty.value, thumb: nothing() }),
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
      executor.interpreter.RunCaptureFlow(
        {
          kind: "RunCaptureFlow",
          jobId,
          tabId: 1,
          windowId: 1,
          rect: withArea({ x: 0, y: 0, width: 100, height: 50 }),
          scale: { kind: "dpr", dpr: 1 },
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
  });

  it("turns a missing or malformed offscreen answer into an error response", async () => {
    for (const answer of [undefined, { ok: true }, { kind: "ok", text: "t" }]) {
      vi.stubGlobal("chrome", {
        tabs: {
          captureVisibleTab: vi.fn(async () => "data:image/png;base64,AA=="),
          sendMessage: vi.fn(async () => ({ ok: true })),
        },
        runtime: {
          getContexts: vi.fn(async () => [{ contextType: "OFFSCREEN_DOCUMENT" }]),
          getURL: (file: string) => `chrome-extension://id/${file}`,
          ContextType: { OFFSCREEN_DOCUMENT: "OFFSCREEN_DOCUMENT" },
          sendMessage: vi.fn(async () => answer),
        },
      });

      const executor = createBackgroundInterpreter();
      const jobId = asJobId("job-silent");
      const dispatched = await new Promise<unknown>((resolve) => {
        executor.interpreter.RunCaptureFlow(
          {
            kind: "RunCaptureFlow",
            jobId,
            tabId: 1,
            windowId: 1,
            rect: withArea({ x: 0, y: 0, width: 100, height: 50 }),
            scale: { kind: "dpr", dpr: 1 },
            dir: "auto",
          },
          (msg) => resolve(msg),
        );
      });

      expect(dispatched).toEqual({
        kind: "CaptureCompleted",
        jobId,
        response: { kind: "error", error: "OCR処理から応答がありません" },
      });
    }
  });
});
