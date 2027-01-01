import { recognizeNdlOcr, warmNdlOcr } from "../../../features/ocr";
import { settle, type RuntimeMessaging } from "../../../shared/api";
import { err, type AsyncHandler, type JobId, type NeedsOf } from "../../../shared/model";
import type { OffscreenToBackgroundMsg } from "../../../entities/messaging";
import type { OffscreenOutcomes, OffscreenOp } from "../../model/offscreen/ops";
import { replyToCall, type NeedsCalls } from "../calls";
import { sendOffscreenToBackground } from "../channels";
import { createThumbnailDataUrl, cropImage } from "./canvas";
import { copyInOffscreen } from "./clipboard";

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
  WarmOcrEngine: () => {
    void warmNdlOcr().catch(() => {});
  },
  Reply: (reply, env: NeedsCalls) => {
    replyToCall(env, reply);
  },
} satisfies AsyncHandler<OffscreenOp, OffscreenOutcomes, never>;

export type OffscreenEnv = NeedsOf<typeof offscreenHandlers>;
