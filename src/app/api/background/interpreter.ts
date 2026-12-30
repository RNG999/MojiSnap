import type { OcrResultResponse } from "../../../entities/ocr";
import { fromMaybe, maybe, type CmdInterpreter, type JobId } from "../../../shared/model";
import type { BackgroundCmd } from "../../model/background/cmd";
import type { BackgroundMsg } from "../../model/background/msg";
import { sendToOffscreen } from "../channels";
import { appendClip } from "./clip";
import { ensureOffscreenDocument } from "./offscreen";
import { saveRunningJobs } from "./session";
import { clearActiveOverlayTab, sendToTab } from "./tab";

/** Shown when the offscreen page gave no answer, or one that is not an OCR result. */
const NO_OCR_RESPONSE = "OCR処理から応答がありません";

async function runCaptureFlow(
  cmd: Extract<BackgroundCmd, { readonly kind: "RunCaptureFlow" }>,
): Promise<OcrResultResponse> {
  const dataUrl = await chrome.tabs.captureVisibleTab(cmd.windowId, { format: "png" });
  void sendToTab(cmd.tabId, { kind: "ocr:captured", jobId: cmd.jobId }).catch(() => {});
  await ensureOffscreenDocument();
  const response = await sendToOffscreen({
    target: "offscreen",
    kind: "ocr:run",
    jobId: cmd.jobId,
    dataUrl,
    rect: cmd.rect,
    scale: cmd.scale,
    dir: cmd.dir,
    tabId: cmd.tabId,
  });
  return fromMaybe<OcrResultResponse>({ kind: "error", error: NO_OCR_RESPONSE }, response);
}

export interface BackgroundCommandExecutor {
  readonly registerReply: (jobId: JobId, reply: (response: OcrResultResponse) => void) => void;
  readonly interpreter: CmdInterpreter<BackgroundCmd, BackgroundMsg>;
}

export function createBackgroundInterpreter(): BackgroundCommandExecutor {
  const pendingReplies = new Map<string, (response: OcrResultResponse) => void>();

  return {
    registerReply: (jobId, reply) => {
      pendingReplies.set(jobId, reply);
    },

    interpreter: {
      SyncRunningJobs: ({ jobs }) => {
        saveRunningJobs(jobs);
      },
      ClearOverlayTab: ({ tabId }) => {
        clearActiveOverlayTab(tabId);
      },
      RunCaptureFlow: (captureCmd, dispatch) => {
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
        void sendToTab(tabId, { kind: "ocr:progress", jobId, status, progress }).catch(() => {});
      },
      ForwardCancelToOffscreen: ({ jobId }) => {
        void sendToOffscreen({ target: "offscreen", kind: "ocr:cancel", jobId }).catch(() => {});
      },
      ReplyCapture: ({ jobId, response, clip }) => {
        const reply = pendingReplies.get(jobId);
        if (!reply) {
          return;
        }
        pendingReplies.delete(jobId);
        maybe(
          () => reply(response),
          (saved) => () => {
            void appendClip(saved.text, saved.thumb)
              .catch(() => {})
              .finally(() => reply(response));
          },
          clip,
        )();
      },
    },
  };
}
