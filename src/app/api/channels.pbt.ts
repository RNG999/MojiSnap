import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { OcrResultResponse } from "../../entities/ocr";
import {
  asJobId,
  just,
  nothing,
  type JobId,
  type Rect,
  isNonEmptyRect,
  type NonEmptyRect,
} from "../../shared/model";
import { INITIAL_BACKGROUND_MODEL, type BackgroundModel } from "../model/background/state";
import { updateBackground } from "../model/background/update";
import { INITIAL_CONTENT_MODEL, type ContentModel } from "../../pages/content";
import { updateContent } from "../../pages/content";
import type { OffscreenCmd } from "../model/offscreen/cmd";
import { INITIAL_OFFSCREEN_MODEL, type OffscreenModel } from "../model/offscreen/state";
import { updateOffscreen } from "../model/offscreen/update";

function withArea(rect: Rect): NonEmptyRect {
  if (!isNonEmptyRect(rect)) {
    throw new Error("the sample rect must have an area");
  }
  return rect;
}

type SystemEvent =
  | { readonly kind: "StartOcr"; readonly jobId: JobId }
  | { readonly kind: "CancelOcr"; readonly jobId: JobId }
  | { readonly kind: "OffscreenProgress"; readonly progress: number; readonly now: number }
  | { readonly kind: "OffscreenComplete"; readonly jobId: JobId; readonly text: string }
  | { readonly kind: "ToggleClipboard" };

interface ComposedState {
  readonly content: ContentModel;
  readonly bg: BackgroundModel;
  readonly offscreen: OffscreenModel;
  readonly savedClips: readonly string[];
  readonly inflightJobs: readonly JobId[];
}

const SAMPLE_RECT = withArea({ x: 10, y: 10, width: 120, height: 60 });

const arbJobId = fc.constantFrom("job-1", "job-2").map(asJobId);

const arbSystemEvent: fc.Arbitrary<SystemEvent> = fc.oneof(
  arbJobId.map((jobId): SystemEvent => ({ kind: "StartOcr", jobId })),
  arbJobId.map((jobId): SystemEvent => ({ kind: "CancelOcr", jobId })),
  fc
    .record({
      progress: fc.double({ min: 0, max: 1, noNaN: true }),
      now: fc.integer({ min: 0, max: 2000 }),
    })
    .map((p): SystemEvent => ({ kind: "OffscreenProgress", ...p })),
  fc
    .record({ jobId: arbJobId, text: fc.constantFrom("", "認識結果A", "認識結果B") })
    .map((p): SystemEvent => ({ kind: "OffscreenComplete", ...p })),
  fc.constant<SystemEvent>({ kind: "ToggleClipboard" }),
);

function deliverRunReply(
  state: ComposedState,
  jobId: JobId,
  response: OcrResultResponse,
): ComposedState {
  const [bg1, bgCmds] = updateBackground(state.bg, { kind: "CaptureCompleted", jobId, response });

  const replyCmd = bgCmds.find((c) => c.kind === "ReplyCapture");
  const nextSavedClips =
    replyCmd && replyCmd.kind === "ReplyCapture" && replyCmd.clip.kind === "just"
      ? [...state.savedClips, replyCmd.clip.value.text]
      : state.savedClips;
  const [c1] =
    replyCmd && replyCmd.kind === "ReplyCapture"
      ? updateContent(state.content, {
          kind: "OcrResponseReceived",
          jobId,
          response: just(replyCmd.response),
        })
      : [state.content];

  return {
    ...state,
    content: c1,
    bg: bg1,
    savedClips: nextSavedClips,
    inflightJobs: state.inflightJobs.filter((id) => id !== jobId),
  };
}

function deliverRunReplies(state: ComposedState, cmds: readonly OffscreenCmd[]): ComposedState {
  return cmds.reduce<ComposedState>(
    (acc, cmd) =>
      cmd.kind === "SendRunReply" ? deliverRunReply(acc, cmd.jobId, cmd.response) : acc,
    state,
  );
}

function stepStartOcr(state: ComposedState, jobId: JobId): ComposedState {
  if (state.inflightJobs.includes(jobId)) {
    return state;
  }
  const [c1] = updateContent(state.content, {
    kind: "CleanPaintReady",
    jobId,
    rect: SAMPLE_RECT,
    overlapsToast: false,
  });
  const [bg1] = updateBackground(state.bg, {
    kind: "CaptureRequested",
    jobId,
    tabId: just(1),
    windowId: just(1),
    rect: SAMPLE_RECT,
    scale: { kind: "viewport", size: { width: 800, height: 600 } },
    dir: "auto",
  });
  const [off1, offCmds] = updateOffscreen(state.offscreen, {
    kind: "RunRequested",
    request: {
      jobId,
      dataUrl: "data:image/png;base64,AA==",
      rect: SAMPLE_RECT,
      scale: { kind: "viewport", size: { width: 800, height: 600 } },
      dir: "auto",
      tabId: 1,
    },
  });
  return deliverRunReplies(
    {
      ...state,
      content: c1,
      bg: bg1,
      offscreen: off1,
      inflightJobs: [...state.inflightJobs, jobId],
    },
    offCmds,
  );
}

function stepCancelOcr(state: ComposedState, jobId: JobId): ComposedState {
  const [c1] = updateContent(state.content, {
    kind: "Clipboard",
    msg: { kind: "CancelJob", jobId },
  });
  const [bg1, bgCmds] = updateBackground(state.bg, {
    kind: "CancelRequested",
    jobId: jobId,
  });
  return bgCmds.reduce<ComposedState>(
    (acc, cmd) => {
      if (cmd.kind !== "CancelOcrOffscreen") {
        return acc;
      }
      const [offscreen, offCmds] = updateOffscreen(acc.offscreen, {
        kind: "CancelReceived",
        jobId: cmd.jobId,
      });
      return deliverRunReplies({ ...acc, offscreen }, offCmds);
    },
    { ...state, content: c1, bg: bg1 },
  );
}

function stepOffscreenProgress(state: ComposedState, progress: number, now: number): ComposedState {
  const [off1, offCmds] = updateOffscreen(state.offscreen, {
    kind: "ProgressEmitted",
    status: "OCR認識中...",
    progress,
    now,
  });
  return offCmds.reduce<ComposedState>(
    (acc, cmd) => {
      if (cmd.kind !== "SendProgressToBg") {
        return acc;
      }
      const m = cmd.message;
      const [bg1, bgCmds] = updateBackground(acc.bg, {
        kind: "ProgressReported",
        jobId: m.jobId,
        tabId: just(m.tabId),
        status: m.status,
        progress: m.progress,
        thumb: m.thumb,
      });
      const content1 = bgCmds.reduce<ContentModel>((cAcc, bCmd) => {
        if (bCmd.kind !== "NotifyTab" || bCmd.message.kind !== "ocr:progress") {
          return cAcc;
        }
        const [nextC] = updateContent(cAcc, {
          kind: "OcrProgress",
          jobId: bCmd.message.jobId,
          status: bCmd.message.status,
          progress: bCmd.message.progress,
        });
        return nextC;
      }, acc.content);
      return { ...acc, bg: bg1, content: content1 };
    },
    { ...state, offscreen: off1 },
  );
}

function stepOffscreenComplete(state: ComposedState, jobId: JobId, text: string): ComposedState {
  const { active, cancelledJobIds } = state.offscreen;
  if (active.kind !== "running" || active.jobId !== jobId) {
    return state;
  }
  const response: OcrResultResponse = cancelledJobIds.includes(jobId)
    ? { kind: "cancelled" }
    : { kind: "ok", text, copied: true, thumb: nothing() };
  const [offscreen] = updateOffscreen(state.offscreen, { kind: "JobFinished", jobId });
  return deliverRunReply({ ...state, offscreen }, jobId, response);
}

function stepSystem(state: ComposedState, ev: SystemEvent): ComposedState {
  if (ev.kind === "StartOcr") {
    return stepStartOcr(state, ev.jobId);
  }
  if (ev.kind === "CancelOcr") {
    return stepCancelOcr(state, ev.jobId);
  }
  if (ev.kind === "OffscreenProgress") {
    return stepOffscreenProgress(state, ev.progress, ev.now);
  }
  if (ev.kind === "OffscreenComplete") {
    return stepOffscreenComplete(state, ev.jobId, ev.text);
  }
  const [content] = updateContent(state.content, { kind: "ToggleClipboard" });
  return { ...state, content };
}

describe("Composed 3-party Poly system PBT (Content x Background x Offscreen)", () => {
  it("never saves clips for cancelled jobs and leaves zero ghost jobs after all inflight jobs drain", async () => {
    await fc.assert(
      fc.property(fc.array(arbSystemEvent, { minLength: 1, maxLength: 40 }), (events) => {
        const initial: ComposedState = {
          content: INITIAL_CONTENT_MODEL,
          bg: INITIAL_BACKGROUND_MODEL,
          offscreen: INITIAL_OFFSCREEN_MODEL,
          savedClips: [],
          inflightJobs: [],
        };

        const afterEvents = events.reduce<ComposedState>((acc, ev) => {
          const prevClips = acc.savedClips.length;
          const next = stepSystem(acc, ev);
          if (ev.kind === "OffscreenComplete" && acc.bg.jobs[ev.jobId]?.cancelled) {
            expect(next.savedClips.length).toBe(prevClips);
          }
          return next;
        }, initial);

        const drained = afterEvents.inflightJobs.reduce<ComposedState>(
          (acc, jobId) => stepOffscreenComplete(acc, jobId, "drain"),
          afterEvents,
        );

        expect(Object.keys(drained.bg.jobs)).toEqual([]);
        expect(Object.keys(drained.content.activeJobs)).toEqual([]);
        expect(drained.offscreen.active.kind).toBe("idle");
        expect(drained.offscreen.queue).toEqual([]);
        expect(drained.offscreen.cancelledJobIds).toEqual([]);
      }),
      { numRuns: 150 },
    );
  });
});
