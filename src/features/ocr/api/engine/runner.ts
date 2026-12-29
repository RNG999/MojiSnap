import { interpretAsync } from "../../../../shared/model";
import type { DirMode } from "../../../../entities/ocr";
import { recognizeOcrProgram } from "../../model/pipeline";
import type { ProgressCb } from "../../model/types";
import { DEFAULT_FETCH_TIMEOUT_MS } from "../cache/opfs";
import { ensureVocab } from "../cache/vocab";
import { getSession } from "../ort/session";
import { createOrtOcrInterpreter } from "./interpreter";

const DEFAULT_JOB_TIMEOUT_MS = 90_000;

export async function warmNdlOcr(onProgress?: ProgressCb): Promise<void> {
  const fetchEnv = { timeoutMs: DEFAULT_FETCH_TIMEOUT_MS };
  await ensureVocab(fetchEnv);
  await getSession("deim", "レイアウトモデル", onProgress, fetchEnv);
}

export async function recognizeNdlOcr(
  canvas: HTMLCanvasElement,
  dirMode: DirMode = "auto",
  onProgress?: ProgressCb,
  isCancelled?: () => boolean,
): Promise<string> {
  const program = recognizeOcrProgram(dirMode, canvas.width, canvas.height);
  const interpreter = createOrtOcrInterpreter({
    canvas,
    fetchTimeoutMs: DEFAULT_FETCH_TIMEOUT_MS,
    jobTimeoutMs: DEFAULT_JOB_TIMEOUT_MS,
    ...(onProgress ? { onProgress } : {}),
    ...(isCancelled ? { isCancelled } : {}),
  });
  const result = await interpretAsync(program, interpreter);
  if (!result.ok) {
    throw new Error(result.error);
  }
  return result.value;
}
