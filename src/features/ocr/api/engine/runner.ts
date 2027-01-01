import { interpret } from "../../../../shared/api";

import type { DirMode } from "../../../../entities/ocr";
import type { NeedsOf } from "../../../../shared/model";
import { recognizeOcrProgram } from "../../model/pipeline";
import type { ProgressCallback } from "../../model/types";
import { DEFAULT_FETCH_TIMEOUT_MS } from "../cache/opfs";
import { ensureVocab } from "../cache/vocab";
import { loadSession } from "../ort/session";
import { ortOcrHandlers } from "./interpreter";

const DEFAULT_JOB_TIMEOUT_MS = 90_000;

/** 先読みは画面に出さないので、進み具合は伝えない。 */
function ignoreProgress(): void {}

export async function warmNdlOcr(): Promise<void> {
  const fetchEnv = { timeoutMs: DEFAULT_FETCH_TIMEOUT_MS };
  await ensureVocab(fetchEnv);
  await loadSession("deim", "レイアウトモデル", ignoreProgress, fetchEnv);
}

export async function recognizeNdlOcr(
  canvas: HTMLCanvasElement,
  dirMode: DirMode,
  onProgress: ProgressCallback,
  isCancelled: () => boolean,
): Promise<string> {
  const program = recognizeOcrProgram(dirMode, canvas.width, canvas.height);
  const env: NeedsOf<typeof ortOcrHandlers> = {
    canvas,
    fetchEnv: { timeoutMs: DEFAULT_FETCH_TIMEOUT_MS },
    deadlineAt: Date.now() + DEFAULT_JOB_TIMEOUT_MS,
    Date: { now: () => Date.now() },
    setTimeout: (handler, ms) => setTimeout(handler, ms),
    onProgress,
    isCancelled,
  };
  const result = await interpret(program, ortOcrHandlers, env);
  if (!result.ok) {
    throw new Error(result.error);
  }
  return result.value;
}
