import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { BackgroundToOffscreenMsg, ContentToBackgroundMsg } from "../../entities/messaging";
import type { OcrResultResponse } from "../../entities/ocr";
import {
  contentCmdProgram,
  INITIAL_CONTENT_MODEL,
  updateContent,
  type ContentCmd,
  type ContentModel,
  type ContentMsg,
} from "../../pages/content";
import { asJobId, just, maybe, nothing, type JobId } from "../../shared/model";
import type { BackgroundCmd } from "../model/background/cmd";
import type { BackgroundMsg } from "../model/background/msg";
import { backgroundCmdProgram } from "../model/background/program";
import { INITIAL_BACKGROUND_MODEL, type BackgroundModel } from "../model/background/state";
import { updateBackground } from "../model/background/update";
import type { OffscreenCmd } from "../model/offscreen/cmd";
import type { OffscreenMsg } from "../model/offscreen/msg";
import { INITIAL_OFFSCREEN_MODEL, type OffscreenModel } from "../model/offscreen/state";
import { updateOffscreen } from "../model/offscreen/update";

type SystemEvent =
  | { readonly kind: "StartOcr"; readonly jobId: JobId }
  | { readonly kind: "CancelOcr"; readonly jobId: JobId }
  | { readonly kind: "OffscreenProgress"; readonly progress: number; readonly now: number }
  | { readonly kind: "OffscreenComplete"; readonly jobId: JobId; readonly text: string }
  | { readonly kind: "ToggleClipboard" };

type ContentProgram = ReturnType<typeof contentCmdProgram>;
type BackgroundProgram = ReturnType<typeof backgroundCmdProgram>;

/**
 * The three programs and what travels between them. A program that asked another for an answer
 * is kept where it stopped, and goes on when the answer comes.
 */
interface ComposedState {
  readonly content: ContentModel;
  readonly bg: BackgroundModel;
  readonly offscreen: OffscreenModel;
  readonly awaitedCaptures: Readonly<Record<string, (answer: unknown) => ContentProgram>>;
  readonly awaitedRuns: Readonly<Record<string, (answer: unknown) => BackgroundProgram>>;
  readonly savedClips: readonly string[];
  readonly inflightJobs: readonly JobId[];
}

const SAMPLE_RECT = { x: 10, y: 10, width: 120, height: 60 };
const SAMPLE_SHOT = "data:image/png;base64,AA==";

function fromContent(msg: ContentToBackgroundMsg): BackgroundMsg {
  return { kind: "Content", msg, from: { tabId: just(1), windowId: just(1) }, requestId: "r1" };
}

function fromBackground(msg: BackgroundToOffscreenMsg): OffscreenMsg {
  return { kind: "Background", msg, requestId: "r1" };
}

function without<V>(record: Readonly<Record<string, V>>, key: string): Readonly<Record<string, V>> {
  return Object.fromEntries(Object.entries(record).filter(([k]) => k !== key));
}

function runContentProgram(state: ComposedState, program: ContentProgram): ComposedState {
  if (program.tag === "pure") {
    return maybe(state, (msg) => tellContent(state, msg), program.value);
  }
  const { op, cont } = program;
  if (op.kind === "ReadViewportSize") {
    return runContentProgram(state, cont({ width: 800, height: 600 }));
  }
  if (op.kind === "RequestCapture") {
    const waiting = {
      ...state,
      awaitedCaptures: { ...state.awaitedCaptures, [op.request.jobId]: cont },
    };
    return tellBackground(waiting, fromContent(op.request));
  }
  throw new Error(`content asked for an operation this test does not answer: ${op.kind}`);
}

function runContentCmd(state: ComposedState, cmd: ContentCmd): ComposedState {
  if (cmd.kind === "CaptureAndRunOcr") {
    return runContentProgram(state, contentCmdProgram(cmd));
  }
  if (cmd.kind === "SendRuntimeMessage") {
    return tellBackground(state, fromContent(cmd.message));
  }
  return state;
}

function tellContent(state: ComposedState, msg: ContentMsg): ComposedState {
  const [content, cmds] = updateContent(state.content, msg);
  return cmds.reduce(runContentCmd, { ...state, content });
}

function runCaptureFlow(state: ComposedState, program: BackgroundProgram): ComposedState {
  if (program.tag === "pure") {
    return maybe(state, (msg) => tellBackground(state, msg), program.value);
  }
  const { op, cont } = program;
  if (op.kind === "CaptureVisibleTab") {
    return runCaptureFlow(state, cont({ ok: true, value: SAMPLE_SHOT }));
  }
  if (op.kind === "NotifyTab") {
    const told = tellContent(state, { kind: "Background", msg: op.message });
    return runCaptureFlow(told, cont(undefined));
  }
  if (op.kind === "EnsureOffscreen") {
    return runCaptureFlow(state, cont({ ok: true, value: undefined }));
  }
  if (op.kind === "RunOcrOffscreen") {
    const waiting = {
      ...state,
      awaitedRuns: { ...state.awaitedRuns, [op.request.jobId]: cont },
    };
    return tellOffscreen(waiting, fromBackground(op.request));
  }
  throw new Error(`background asked for an operation this test does not answer: ${op.kind}`);
}

function replyCapture(
  state: ComposedState,
  { jobId, response, clip }: Extract<BackgroundCmd, { readonly kind: "ReplyCapture" }>,
): ComposedState {
  const resume = state.awaitedCaptures[jobId];
  const replied: ComposedState = {
    ...state,
    awaitedCaptures: without(state.awaitedCaptures, jobId),
    savedClips: clip.kind === "just" ? [...state.savedClips, clip.value.text] : state.savedClips,
    inflightJobs: state.inflightJobs.filter((id) => id !== jobId),
  };
  return resume === undefined
    ? replied
    : runContentProgram(replied, resume({ ok: true, value: just(response) }));
}

function runBackgroundCmd(state: ComposedState, cmd: BackgroundCmd): ComposedState {
  if (cmd.kind === "RunCaptureFlow") {
    return runCaptureFlow(state, backgroundCmdProgram(cmd));
  }
  if (cmd.kind === "ReplyCapture") {
    return replyCapture(state, cmd);
  }
  if (cmd.kind === "CancelOcrOffscreen") {
    return tellOffscreen(
      state,
      fromBackground({ target: "offscreen", kind: "ocr:cancel", jobId: cmd.jobId }),
    );
  }
  if (cmd.kind === "NotifyTab") {
    return tellContent(state, { kind: "Background", msg: cmd.message });
  }
  return state;
}

function tellBackground(state: ComposedState, msg: BackgroundMsg): ComposedState {
  const [bg, cmds] = updateBackground(state.bg, msg);
  return cmds.reduce(runBackgroundCmd, { ...state, bg });
}

function answerRun(state: ComposedState, jobId: JobId, response: OcrResultResponse): ComposedState {
  const resume = state.awaitedRuns[jobId];
  return resume === undefined
    ? state
    : runCaptureFlow(
        { ...state, awaitedRuns: without(state.awaitedRuns, jobId) },
        resume({ ok: true, value: just(response) }),
      );
}

function runOffscreenCmd(state: ComposedState, cmd: OffscreenCmd): ComposedState {
  if (cmd.kind === "SendRunReply") {
    return answerRun(state, cmd.jobId, cmd.response);
  }
  if (cmd.kind === "SendProgressToBackground") {
    return tellBackground(state, { kind: "Offscreen", msg: cmd.message });
  }
  return state;
}

function tellOffscreen(state: ComposedState, msg: OffscreenMsg): ComposedState {
  const [offscreen, cmds] = updateOffscreen(state.offscreen, msg);
  return cmds.reduce(runOffscreenCmd, { ...state, offscreen });
}

/** The OCR engine finishing the job offscreen is running: its answer, then the next job. */
function stepOffscreenComplete(state: ComposedState, jobId: JobId, text: string): ComposedState {
  const { active, cancelledJobIds } = state.offscreen;
  if (active.kind !== "running" || active.jobId !== jobId) {
    return state;
  }
  const response: OcrResultResponse = cancelledJobIds.includes(jobId)
    ? { kind: "cancelled" }
    : { kind: "ok", text, copied: true, thumb: nothing() };
  return answerRun(tellOffscreen(state, { kind: "JobFinished", jobId }), jobId, response);
}

function stepStartOcr(state: ComposedState, jobId: JobId): ComposedState {
  if (state.inflightJobs.includes(jobId)) {
    return state;
  }
  return tellContent(
    { ...state, inflightJobs: [...state.inflightJobs, jobId] },
    { kind: "CleanPaintReady", jobId, rect: SAMPLE_RECT, overlapsToast: false },
  );
}

function stepSystem(state: ComposedState, ev: SystemEvent): ComposedState {
  if (ev.kind === "StartOcr") {
    return stepStartOcr(state, ev.jobId);
  }
  if (ev.kind === "CancelOcr") {
    return tellContent(state, { kind: "Clipboard", msg: { kind: "CancelJob", jobId: ev.jobId } });
  }
  if (ev.kind === "OffscreenProgress") {
    return tellOffscreen(state, {
      kind: "ProgressEmitted",
      status: "OCR認識中...",
      progress: ev.progress,
      now: ev.now,
    });
  }
  if (ev.kind === "OffscreenComplete") {
    return stepOffscreenComplete(state, ev.jobId, ev.text);
  }
  return tellContent(state, { kind: "Background", msg: { kind: "clipboard:toggle" } });
}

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

const INITIAL: ComposedState = {
  content: INITIAL_CONTENT_MODEL,
  bg: INITIAL_BACKGROUND_MODEL,
  offscreen: INITIAL_OFFSCREEN_MODEL,
  awaitedCaptures: {},
  awaitedRuns: {},
  savedClips: [],
  inflightJobs: [],
};

describe("Composed 3-party Poly system PBT (Content x Background x Offscreen)", () => {
  it("never saves clips for cancelled jobs and leaves zero ghost jobs after all inflight jobs drain", async () => {
    await fc.assert(
      fc.property(fc.array(arbSystemEvent, { minLength: 1, maxLength: 40 }), (events) => {
        const afterEvents = events.reduce<ComposedState>((acc, ev) => {
          const prevClips = acc.savedClips.length;
          const next = stepSystem(acc, ev);
          if (ev.kind === "OffscreenComplete" && acc.bg.jobs[ev.jobId]?.cancelled) {
            expect(next.savedClips.length).toBe(prevClips);
          }
          return next;
        }, INITIAL);

        const drained = afterEvents.inflightJobs.reduce<ComposedState>(
          (acc, jobId) => stepOffscreenComplete(acc, jobId, "drain"),
          afterEvents,
        );

        expect(Object.keys(drained.bg.jobs)).toEqual([]);
        expect(Object.keys(drained.content.activeJobs)).toEqual([]);
        expect(drained.offscreen.active.kind).toBe("idle");
        expect(drained.offscreen.queue).toEqual([]);
        expect(drained.offscreen.cancelledJobIds).toEqual([]);
        expect(drained.awaitedCaptures).toEqual({});
        expect(drained.awaitedRuns).toEqual({});
      }),
      { numRuns: 150 },
    );
  });

  it("carries one capture from the page through background and offscreen and back", () => {
    const jobId = asJobId("job-1");
    const selected: ComposedState = {
      ...INITIAL,
      content: { ...INITIAL_CONTENT_MODEL, toastHiddenForCapture: true },
    };
    const started = stepSystem(selected, { kind: "StartOcr", jobId });
    expect(Object.keys(started.bg.jobs)).toEqual([jobId]);
    expect(started.offscreen.active).toMatchObject({ kind: "running", jobId });
    expect(Object.keys(started.awaitedCaptures)).toEqual([jobId]);
    expect(Object.keys(started.awaitedRuns)).toEqual([jobId]);
    expect(started.content.toastHiddenForCapture).toBe(false);

    const finished = stepSystem(started, { kind: "OffscreenComplete", jobId, text: "認識結果A" });
    expect(finished.savedClips).toEqual(["認識結果A"]);
    expect(finished.inflightJobs).toEqual([]);
    expect(finished.bg.jobs).toEqual({});
    expect(finished.content.activeJobs).toEqual({});
    expect(finished.awaitedCaptures).toEqual({});
    expect(finished.awaitedRuns).toEqual({});
  });

  it("saves nothing for a capture the page cancelled while offscreen was running it", () => {
    const jobId = asJobId("job-1");
    const started = stepSystem(INITIAL, { kind: "StartOcr", jobId });
    const cancelled = stepSystem(started, { kind: "CancelOcr", jobId });
    expect(cancelled.offscreen.cancelledJobIds).toEqual([jobId]);

    const finished = stepSystem(cancelled, { kind: "OffscreenComplete", jobId, text: "認識結果A" });
    expect(finished.savedClips).toEqual([]);
    expect(finished.bg.jobs).toEqual({});
    expect(finished.offscreen.cancelledJobIds).toEqual([]);
    expect(finished.awaitedRuns).toEqual({});
  });
});
