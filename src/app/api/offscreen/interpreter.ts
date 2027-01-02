import { recognizeNdlOcr, warmNdlOcr, type OcrHostEnv } from "../../../features/ocr";

export { createOcrHost } from "../../../features/ocr";
import { settle } from "../../../shared/api";
import { err, type AsyncHandler, type JobId, type NeedsOf } from "../../../shared/model";
import { offscreenToBackground } from "../../../entities/messaging";
import type { OffscreenSignature } from "../../model/offscreen/signature";
import { replyToCall, type NeedsCalls } from "../calls";
import { tellChannel } from "../channels";
import { createThumbnailDataUrl, cropImage, type NeedsDocument } from "./canvas";
import { copyInOffscreen, type NeedsCopyDocument } from "./clipboard";

const THUMBNAIL_MAX_EDGE = 960;

interface NeedsCancels {
  readonly cancelledJobs: Set<JobId>;
}

interface NeedsImages {
  readonly croppedImages: Map<JobId, HTMLCanvasElement>;
}

interface NeedsOcrHost {
  readonly ocrHost: OcrHostEnv;
}

interface NeedsProgress {
  readonly reportProgress: (status: string, progress: number) => void;
}

export const offscreenHandlers = {
  "ocr:progress": tellChannel(offscreenToBackground),
  ReadJobCancelled: ({ jobId }, { cancelledJobs }: NeedsCancels) => cancelledJobs.has(jobId),
  CancelJob: ({ jobId }, { cancelledJobs }: NeedsCancels) => {
    cancelledJobs.add(jobId);
  },
  CropImage: (
    { jobId, dataUrl, rect, scale },
    { croppedImages, document }: NeedsImages & NeedsDocument,
  ) =>
    settle(async () => {
      const canvas = await cropImage(dataUrl, rect, scale, { document });
      croppedImages.set(jobId, canvas);
      return createThumbnailDataUrl(canvas, THUMBNAIL_MAX_EDGE, { document });
    }),
  RecognizeText: (
    { jobId, writingMode },
    {
      croppedImages,
      cancelledJobs,
      reportProgress,
      ocrHost,
    }: NeedsImages & NeedsCancels & NeedsProgress & NeedsOcrHost,
  ) => {
    const canvas = croppedImages.get(jobId);
    return canvas === undefined
      ? err({ kind: "failed", message: "切り出した画像がありません" })
      : recognizeNdlOcr(
          canvas,
          writingMode,
          reportProgress,
          () => cancelledJobs.has(jobId),
          ocrHost,
        );
  },
  CopyText: ({ text }, { document }: NeedsCopyDocument) => copyInOffscreen(text, { document }),
  ReleaseJob: ({ jobId }, { croppedImages, cancelledJobs }: NeedsImages & NeedsCancels) => {
    croppedImages.delete(jobId);
    cancelledJobs.delete(jobId);
  },
  WarmOcrEngine: (_op, { ocrHost }: NeedsOcrHost) => {
    void warmNdlOcr(ocrHost).catch(() => {});
  },
  Reply: (reply, env: NeedsCalls) => {
    replyToCall(env, reply);
  },
} as const satisfies AsyncHandler<OffscreenSignature, never>;

export type OffscreenEnv = NeedsOf<typeof offscreenHandlers>;
