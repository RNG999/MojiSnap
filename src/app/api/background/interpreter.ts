import type { OcrResultResponse } from "../../../entities/ocr";
import { matchKind, type JobId } from "../../../shared/model";
import type { BackgroundCmd } from "../../model/background/cmd";
import type { BackgroundMsg } from "../../model/background/msg";
import { sendToOffscreen } from "../channels";
import { appendClip } from "./clip";
import { ensureOffscreenDocument } from "./offscreen";
import { saveRunningJobs } from "./session";
import { clearActiveOverlayTab, sendToTab } from "./tab";

async function runCaptureFlow(
  cmd: Extract<BackgroundCmd, { readonly kind: "RunCaptureFlow" }>,
): Promise<OcrResultResponse> {
  if (cmd.tabId.kind !== "just" || cmd.windowId.kind !== "just") {
    return { kind: "error", error: "タブ情報を取得できませんでした" };
  }
  const tabId = cmd.tabId.value;
  const dataUrl = await chrome.tabs.captureVisibleTab(cmd.windowId.value, { format: "png" });
  void sendToTab(tabId, { type: "ocr:captured", jobId: cmd.jobId }).catch(() => {});
  await ensureOffscreenDocument();
  return await sendToOffscreen({
    target: "offscreen",
    type: "ocr:run",
    jobId: cmd.jobId,
    dataUrl,
    rect: cmd.rect,
    dpr: cmd.dpr,
    dir: cmd.dir,
    tabId,
  });
}

export interface BackgroundCommandExecutor {
  readonly registerReply: (jobId: JobId, reply: (response: OcrResultResponse) => void) => void;
  readonly execute: (cmd: BackgroundCmd, dispatch: (msg: BackgroundMsg) => void) => void;
}

export function createBackgroundInterpreter(): BackgroundCommandExecutor {
  const pendingReplies = new Map<string, (response: OcrResultResponse) => void>();

  return {
    registerReply: (jobId, reply) => {
      pendingReplies.set(jobId, reply);
    },

    execute: (cmd, dispatch) => {
      matchKind(cmd, {
        SyncRunningJobs: ({ jobs }) => {
          saveRunningJobs(jobs);
        },
        ClearOverlayTab: ({ tabId }) => {
          if (tabId.kind === "just") {
            clearActiveOverlayTab(tabId.value);
          }
        },
        RunCaptureFlow: (captureCmd) => {
          void runCaptureFlow(captureCmd)
            .then((response) => {
              dispatch({ kind: "CaptureCompleted", jobId: captureCmd.jobId, response });
            })
            .catch((err: unknown) => {
              dispatch({
                kind: "CaptureFailed",
                jobId: captureCmd.jobId,
                error: err instanceof Error ? err.message : String(err),
              });
            });
        },
        ForwardProgressToTab: ({ tabId, jobId, status, progress }) => {
          void sendToTab(tabId, { type: "ocr:progress", jobId, status, progress }).catch(() => {});
        },
        ForwardCancelToOffscreen: ({ jobId }) => {
          void sendToOffscreen({ target: "offscreen", type: "ocr:cancel", jobId }).catch(() => {});
        },
        ReplyCapture: ({ jobId, response, clip }) => {
          const reply = pendingReplies.get(jobId);
          if (!reply) {
            return;
          }
          pendingReplies.delete(jobId);
          if (clip.kind === "just") {
            void appendClip(clip.value.text, clip.value.thumb)
              .catch(() => {})
              .finally(() => reply(response));
            return;
          }
          reply(response);
        },
      });
    },
  };
}
