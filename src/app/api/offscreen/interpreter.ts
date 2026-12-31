import type { OcrResultResponse } from "../../../entities/ocr";
import { recognizeNdlOcr, warmNdlOcr } from "../../../features/ocr";
import type { RuntimeMessaging } from "../../../shared/api";
import {
  err,
  ok,
  type AsyncHandler,
  type JobId,
  type NeedsOf,
  type Result,
} from "../../../shared/model";
import type { OffscreenToBgMsg } from "../../model/messages";
import type { OffscreenAnswers, OffscreenOp } from "../../model/offscreen/ops";
import { sendOffscreenToBg } from "../channels";
import { createThumbnailDataUrl, cropImage } from "./canvas";
import { copyInOffscreen } from "./clipboard";

type RunReply = (response: OcrResultResponse) => void;
type CopyReply = (response: { readonly ok: boolean }) => void;

interface NeedsChannel {
  readonly chrome: RuntimeMessaging<OffscreenToBgMsg>;
}

interface NeedsAborts {
  readonly abortedJobs: Set<JobId>;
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

async function settle<T>(task: () => Promise<T>): Promise<Result<T, string>> {
  try {
    return ok(await task());
  } catch (error: unknown) {
    return err(error instanceof Error ? error.message : String(error));
  }
}

export const offscreenHandlers = {
  SendProgressToBg: ({ message }, { chrome }: NeedsChannel) => {
    void sendOffscreenToBg(chrome, message).catch(() => {});
  },
  ReadJobAborted: ({ jobId }, { abortedJobs }: NeedsAborts) => abortedJobs.has(jobId),
  AbortJob: ({ jobId }, { abortedJobs }: NeedsAborts) => {
    abortedJobs.add(jobId);
  },
  CropImage: ({ jobId, dataUrl, rect, scale }, { croppedImages }: NeedsImages) =>
    settle(async () => {
      const canvas = await cropImage(dataUrl, rect, scale);
      croppedImages.set(jobId, canvas);
      return createThumbnailDataUrl(canvas);
    }),
  RecognizeText: (
    { jobId, dir },
    { croppedImages, abortedJobs, reportProgress }: NeedsImages & NeedsAborts & NeedsProgress,
  ) => {
    const canvas = croppedImages.get(jobId);
    return canvas === undefined
      ? err("切り出した画像がありません")
      : settle(() => recognizeNdlOcr(canvas, dir, reportProgress, () => abortedJobs.has(jobId)));
  },
  CopyText: ({ text }) => copyInOffscreen(text),
  ReleaseJob: ({ jobId }, { croppedImages, abortedJobs }: NeedsImages & NeedsAborts) => {
    croppedImages.delete(jobId);
    abortedJobs.delete(jobId);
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
} satisfies AsyncHandler<OffscreenOp, OffscreenAnswers, never>;

export type OffscreenEnv = NeedsOf<typeof offscreenHandlers>;
