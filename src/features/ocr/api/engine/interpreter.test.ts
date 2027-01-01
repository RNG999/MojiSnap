import { describe, expect, it } from "vitest";
import { interpretAsync } from "../../../../shared/api";
import { perform } from "../../../../shared/model";
import type { OcrAnswers, OcrOp } from "../../model/ops";
import { ortOcrHandlers } from "./interpreter";

type CheckAbort = Extract<OcrOp, { readonly kind: "CheckAbort" }>;

const check = perform<CheckAbort, Pick<OcrAnswers, "CheckAbort">, CheckAbort>({
  kind: "CheckAbort",
});

describe("ortOcrHandlers", () => {
  it("rejects with AbortError when the job is cancelled", async () => {
    const env = { isCancelled: () => true, deadlineAt: 1_000, Date: { now: () => 0 } };
    await expect(interpretAsync(check, ortOcrHandlers, env)).rejects.toMatchObject({
      name: "AbortError",
    });
  });

  it("rejects once the clock passes the deadline", async () => {
    const clock = { at: 0 };
    const env = { isCancelled: () => false, deadlineAt: 1_000, Date: { now: () => clock.at } };
    await expect(interpretAsync(check, ortOcrHandlers, env)).resolves.toBeUndefined();
    clock.at = 1_500;
    await expect(interpretAsync(check, ortOcrHandlers, env)).rejects.toThrow("タイムアウト");
  });
});
