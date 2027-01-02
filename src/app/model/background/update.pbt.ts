import * as fc from "fast-check";
import { assert, describe, expect, it } from "vitest";
import {
  type ContentToBackgroundRequest,
  jobCallNo,
  receivedMsg,
  contentToBackground,
  offscreenToBackground,
} from "../../../entities/messaging";
import type { WritingMode, OcrReply } from "../../../entities/ocr";
import {
  asClipId,
  asJobId,
  just,
  nothing,
  toSafeImageDataUrl,
  type JobId,
  type Maybe,
  isNonEmptyRect,
  type NonEmptyRect,
} from "../../../shared/model";
import type { BackgroundCmd } from "./cmd";
import type { BackgroundMsg, ContentSender } from "./msg";
import { INITIAL_BACKGROUND_MODEL, type BackgroundModel } from "./state";
import { updateBackground } from "./update";
import { isOffscreenSender, isOwnSender } from "../../../shared/api";

const ownSender = { id: "x" };
assert(isOwnSender(ownSender, { id: "x" }));
const OWN = ownSender;

const offscreenSender = { id: "x", url: "offscreen" };
assert(isOffscreenSender(offscreenSender, { id: "x", getURL: () => "offscreen" }));
const OFFSCREEN = offscreenSender;

const arbJobId: fc.Arbitrary<JobId> = fc
  .constantFrom("job-1", "job-2", "job-3")
  .map((id) => asJobId(id));

const arbMaybeTabId: fc.Arbitrary<Maybe<number>> = fc.oneof(
  fc.constant(nothing<number>()),
  fc.constantFrom(1, 2).map((id) => just(id)),
);

const arbWritingMode: fc.Arbitrary<WritingMode> = fc.constantFrom("auto", "v", "h");

const arbRect: fc.Arbitrary<NonEmptyRect> = fc
  .record({
    x: fc.integer({ min: 0, max: 500 }),
    y: fc.integer({ min: 0, max: 500 }),
    width: fc.integer({ min: 10, max: 400 }),
    height: fc.integer({ min: 10, max: 400 }),
  })
  .filter(isNonEmptyRect);

const arbResponse: fc.Arbitrary<OcrReply> = fc.oneof(
  fc.constant<OcrReply>({ kind: "cancelled" }),
  fc.constant<OcrReply>({ kind: "error", error: "ocr-failed" }),
  fc
    .record({ text: fc.constantFrom("", "  ", "認識テキスト"), copied: fc.boolean() })
    .map(({ text, copied }): OcrReply => ({ kind: "recognized", text, copied, thumb: nothing() })),
);

const arbTab = arbMaybeTabId.map((tabId) =>
  tabId.kind === "just" ? just({ id: tabId.value, url: nothing<string>() }) : nothing(),
);

function fromContent(
  msg: ContentToBackgroundRequest,
  from: ContentSender = { tabId: just(1), windowId: just(1) },
): BackgroundMsg {
  return {
    kind: "Content",
    msg: receivedMsg(contentToBackground, msg, "r1", OWN),
    from,
  };
}

/** Requests that keep nothing in the model: each is handed on as one command. */
const arbRequest: fc.Arbitrary<BackgroundMsg> = fc.oneof(
  arbTab.map((tab): BackgroundMsg => ({ kind: "OverlayToggleRequested", tab })),
  arbTab.map((tab): BackgroundMsg => ({ kind: "ClipPanelToggleRequested", tab })),
  fc.constant(fromContent({ kind: "ocr:warm" })),
  fc.constant(fromContent({ kind: "clipboard:write", text: "写し" })),
  fc.constant(fromContent({ kind: "clips:delete", id: asClipId("clip-1") })),
  fc.constant(fromContent({ kind: "clips:edit", id: asClipId("clip-1"), text: "t" })),
  fc.constant(fromContent({ kind: "clips:revertToExtracted", id: asClipId("clip-1") })),
  fc.constant(fromContent({ kind: "clips:clear" })),
);

const arbBackgroundMsg: fc.Arbitrary<BackgroundMsg> = fc.oneof(
  fc
    .record({
      jobId: arbJobId,
      tabId: arbMaybeTabId,
      windowId: arbMaybeTabId,
      rect: arbRect,
      scale: fc.constantFrom(
        { kind: "viewport" as const, size: { width: 800, height: 600 } },
        { kind: "viewport" as const, size: { width: 390, height: 844 } },
      ),
      writingMode: arbWritingMode,
    })
    .map(({ tabId, windowId, ...request }): BackgroundMsg =>
      fromContent({ kind: "ocr:capture", ...request }, { tabId, windowId }),
    ),
  fc
    .record({
      jobId: arbJobId,
      tabId: fc.constantFrom(1, 2),
      status: fc.constantFrom("", "認識中..."),
      progress: fc.double({ min: -0.5, max: 1.5, noNaN: true }),
      thumb: fc.constantFrom("", "data:image/jpeg;base64,AA==").map(toSafeImageDataUrl),
    })
    .map((p): BackgroundMsg => ({
      kind: "Offscreen",
      msg: receivedMsg(
        offscreenToBackground,
        { target: "background", kind: "ocr:progress", ...p },
        "r1",
        OFFSCREEN,
      ),
    })),
  arbJobId.map((jobId) => fromContent({ kind: "ocr:cancel", jobId })),
  fc
    .record({ jobId: arbJobId, response: arbResponse })
    .map((p): BackgroundMsg => ({ kind: "CaptureCompleted", ...p })),
  fc
    .record({ jobId: arbJobId, error: fc.constant("boom") })
    .map((p): BackgroundMsg => ({ kind: "CaptureFailed", ...p })),
  fc
    .record({ tabId: fc.constantFrom(1, 2), open: fc.boolean() })
    .map((p): BackgroundMsg => ({ kind: "OverlayToggled", ...p })),
  arbRequest,
);

/** Whether the command replies to the call: a reply, or a flow that ends in one. */
function repliesTo(cmd: BackgroundCmd, callNo: string): boolean {
  if (cmd.kind === "Reply" || cmd.kind === "WriteClipboard") {
    return cmd.callNo === callNo;
  }
  return (
    (cmd.kind === "ReplyCapture" || cmd.kind === "RunCaptureFlow") &&
    jobCallNo(cmd.jobId) === callNo
  );
}

function assertSyncConsistency(model: BackgroundModel, cmds: readonly BackgroundCmd[]): void {
  const expectedIds = Object.values(model.jobs)
    .filter((j) => !j.cancelled)
    .map((j) => j.id);
  for (const cmd of cmds) {
    if (cmd.kind === "SaveRunningJobs") {
      expect(cmd.jobs.map((j) => j.id)).toEqual(expectedIds);
    }
  }
}

function assertCancellationRaceSafety(
  prev: BackgroundModel,
  msg: BackgroundMsg,
  next: BackgroundModel,
  cmds: readonly BackgroundCmd[],
): void {
  if (msg.kind === "Offscreen") {
    const prevJob = prev.jobs[msg.msg.jobId];
    if (!prevJob || prevJob.cancelled) {
      expect(cmds.filter((cmd) => cmd.kind !== "Reply")).toEqual([]);
    }
  }
  if (msg.kind === "CaptureCompleted") {
    expect(next.jobs[msg.jobId]).toBeUndefined();
    const prevJob = prev.jobs[msg.jobId];
    if (prevJob?.cancelled || msg.response.kind === "cancelled") {
      expect(cmds).toContainEqual({
        kind: "ReplyCapture",
        jobId: msg.jobId,
        response: { kind: "cancelled" },
        clip: nothing(),
      });
    }
  }
  if (msg.kind === "CaptureFailed") {
    expect(next.jobs[msg.jobId]).toBeUndefined();
    expect(cmds).toContainEqual({
      kind: "ReplyCapture",
      jobId: msg.jobId,
      response: { kind: "error", error: msg.error },
      clip: nothing(),
    });
  }
}

describe("Background update: invariants that hold after any sequence of messages", () => {
  it("preserves job lifecycle, cancellation dominance, and SaveRunningJobs consistency", async () => {
    await fc.assert(
      fc.property(fc.array(arbBackgroundMsg, { minLength: 1, maxLength: 50 }), (msgs) => {
        msgs.reduce<BackgroundModel>((model, msg) => {
          const [nextModel, cmds] = updateBackground(model, msg);
          assertSyncConsistency(nextModel, cmds);
          assertCancellationRaceSafety(model, msg, nextModel, cmds);
          for (const job of Object.values(nextModel.jobs)) {
            expect(job.progress).toBeGreaterThanOrEqual(0);
            expect(job.progress).toBeLessThanOrEqual(1);
          }
          return nextModel;
        }, INITIAL_BACKGROUND_MODEL);
      }),
      { numRuns: 150 },
    );
  });

  it("hands a request on as one command and leaves the model as it was", async () => {
    await fc.assert(
      fc.property(fc.array(arbBackgroundMsg, { maxLength: 20 }), arbRequest, (history, request) => {
        const model = history.reduce<BackgroundModel>(
          (current, msg) => updateBackground(current, msg)[0],
          INITIAL_BACKGROUND_MODEL,
        );
        const [next, cmds] = updateBackground(model, request);
        expect(next).toEqual(model);
        expect(cmds.filter((cmd) => cmd.kind !== "Reply")).toHaveLength(1);
      }),
      { numRuns: 150 },
    );
  });

  it("replies to what content or offscreen sent exactly once: at once, or by a command that will", async () => {
    await fc.assert(
      fc.property(fc.array(arbBackgroundMsg, { minLength: 1, maxLength: 30 }), (msgs) => {
        msgs.reduce<BackgroundModel>((model, msg) => {
          const [next, cmds] = updateBackground(model, msg);
          if (msg.kind === "Content" || msg.kind === "Offscreen") {
            expect(cmds.filter((cmd) => repliesTo(cmd, msg.msg.callNo))).toHaveLength(1);
          }
          return next;
        }, INITIAL_BACKGROUND_MODEL);
      }),
      { numRuns: 300 },
    );
  });

  it("replies to a capture exactly once when its flow ends", async () => {
    await fc.assert(
      fc.property(fc.array(arbBackgroundMsg, { minLength: 1, maxLength: 30 }), (msgs) => {
        msgs.reduce<BackgroundModel>((model, msg) => {
          const [next, cmds] = updateBackground(model, msg);
          if (msg.kind === "CaptureCompleted" || msg.kind === "CaptureFailed") {
            expect(
              cmds.filter((cmd) => cmd.kind === "ReplyCapture" && cmd.jobId === msg.jobId),
            ).toHaveLength(1);
          }
          return next;
        }, INITIAL_BACKGROUND_MODEL);
      }),
      { numRuns: 150 },
    );
  });

  it("names as overlay tab only the tab that last reported its overlay open", async () => {
    await fc.assert(
      fc.property(fc.array(arbBackgroundMsg, { maxLength: 50 }), (msgs) => {
        msgs.reduce<BackgroundModel>((model, msg) => {
          const [next] = updateBackground(model, msg);
          if (msg.kind === "OverlayToggled") {
            expect(next.overlayTabId).toEqual(msg.open ? just(msg.tabId) : nothing());
          } else if (msg.kind !== "Content" || msg.msg.kind !== "ocr:capture") {
            expect(next.overlayTabId).toEqual(model.overlayTabId);
          }
          return next;
        }, INITIAL_BACKGROUND_MODEL);
      }),
      { numRuns: 150 },
    );
  });

  it("replies to a capture request for a rect without area with an error, and keeps no job for it", async () => {
    await fc.assert(
      fc.property(
        fc.array(arbBackgroundMsg, { maxLength: 20 }),
        fc.constantFrom(
          { width: 0, height: 40 },
          { width: 40, height: 0 },
          { width: -1, height: 9 },
        ),
        (msgs, size) => {
          const model = msgs.reduce<BackgroundModel>(
            (acc, msg) => updateBackground(acc, msg)[0],
            INITIAL_BACKGROUND_MODEL,
          );
          const jobId = asJobId("without-area");
          const [next, cmds] = updateBackground(
            model,
            fromContent({
              kind: "ocr:capture",
              jobId,
              rect: { x: 0, y: 0, ...size },
              scale: { kind: "viewport", size: { width: 800, height: 600 } },
              writingMode: "auto",
            }),
          );
          expect(next).toEqual(model);
          expect(cmds).toEqual([
            {
              kind: "ReplyCapture",
              jobId,
              response: { kind: "error", error: "選択範囲が不正です" },
              clip: nothing(),
            },
          ]);
        },
      ),
      { numRuns: 100 },
    );
  });
});
