import type { OcrResultResponse } from "../../../entities/ocr";
import { recognizeNdlOcr, warmNdlOcr } from "../../../features/ocr";
import { settle, type RuntimeMessaging } from "../../../shared/api";
import { err, type AsyncHandler, type JobId, type NeedsOf } from "../../../shared/model";
import type { OffscreenToBackgroundMsg } from "../../../entities/messaging";
import type { OffscreenOutcomes, OffscreenOp } from "../../model/offscreen/ops";
import { sendOffscreenToBackground } from "../channels";
import { createThumbnailDataUrl, cropImage } from "./canvas";
import { copyInOffscreen } from "./clipboard";

type RunReply = (response: OcrResultResponse) => void;
type CopyReply = (response: { readonly ok: boolean }) => void;

interface NeedsChannel {
  readonly chrome: RuntimeMessaging<OffscreenToBackgroundMsg>;
}

interface NeedsCancels {
  readonly cancelledJobs: Set<JobId>;
}

interface NeedsImages {
  readonly croppedImages: Map<JobId, HTMLCanvasElement>;
}

interface NeedsProgress {
  readonly reportProgress: (status: string, progress: number) => void;
}

interface NeedsRunReplies {
  readonly pendingRunReplies: Map<JobId, RunReply>;
}

interface NeedsCopyReplies {
  readonly pendingCopyReplies: Map<string, CopyReply>;
}

export function registerRunReply(
  { pendingRunReplies }: NeedsRunReplies,
  jobId: JobId,
  reply: RunReply,
): void {
  pendingRunReplies.set(jobId, reply);
}

export function registerCopyReply(
  { pendingCopyReplies }: NeedsCopyReplies,
  requestId: string,
  reply: CopyReply,
): void {
  pendingCopyReplies.set(requestId, reply);
}

export const offscreenHandlers = {
  SendProgressToBackground: ({ message }, { chrome }: NeedsChannel) => {
    void sendOffscreenToBackground(chrome, message).catch(() => {});
  },
  ReadJobCancelled: ({ jobId }, { cancelledJobs }: NeedsCancels) => cancelledJobs.has(jobId),
  CancelJob: ({ jobId }, { cancelledJobs }: NeedsCancels) => {
    cancelledJobs.add(jobId);
  },
  CropImage: ({ jobId, dataUrl, rect, scale }, { croppedImages }: NeedsImages) =>
    settle(async () => {
      const canvas = await cropImage(dataUrl, rect, scale);
      croppedImages.set(jobId, canvas);
      return createThumbnailDataUrl(canvas);
    }),
  RecognizeText: (
    { jobId, dir },
    { croppedImages, cancelledJobs, reportProgress }: NeedsImages & NeedsCancels & NeedsProgress,
  ) => {
    const canvas = croppedImages.get(jobId);
    return canvas === undefined
      ? err("切り出した画像がありません")
      : settle(() => recognizeNdlOcr(canvas, dir, reportProgress, () => cancelledJobs.has(jobId)));
  },
  CopyText: ({ text }) => copyInOffscreen(text),
  ReleaseJob: ({ jobId }, { croppedImages, cancelledJobs }: NeedsImages & NeedsCancels) => {
    croppedImages.delete(jobId);
    cancelledJobs.delete(jobId);
  },
  SendRunReply: ({ jobId, response }, { pendingRunReplies }: NeedsRunReplies) => {
    const reply = pendingRunReplies.get(jobId);
    pendingRunReplies.delete(jobId);
    reply?.(response);
  },
  WarmOcrEngine: () => {
    void warmNdlOcr().catch(() => {});
  },
  SendCopyReply: ({ requestId, ok: copied }, { pendingCopyReplies }: NeedsCopyReplies) => {
    const reply = pendingCopyReplies.get(requestId);
    pendingCopyReplies.delete(requestId);
    reply?.({ ok: copied });
  },
} satisfies AsyncHandler<OffscreenOp, OffscreenOutcomes, never>;

export type OffscreenEnv = NeedsOf<typeof offscreenHandlers>;
