import { describe, expect, it } from "vitest";
import { interpret } from "../../../../shared/api";
import { perform } from "../../../../shared/model";
import type { OcrSignature } from "../../model/signature";
import { ortOcrHandlers } from "./interpreter";

const check = perform<Pick<OcrSignature, "CheckAbort">, "CheckAbort">({
  kind: "CheckAbort",
});

describe("ortOcrHandlers", () => {
  it("rejects with AbortError when the job is cancelled", async () => {
    const env = { isCancelled: () => true, deadlineAt: 1_000, Date: { now: () => 0 } };
    await expect(interpret(check, ortOcrHandlers, env)).rejects.toMatchObject({
      name: "AbortError",
    });
  });

  it("rejects once the clock passes the deadline", async () => {
    const clock = { at: 0 };
    const env = { isCancelled: () => false, deadlineAt: 1_000, Date: { now: () => clock.at } };
    await expect(interpret(check, ortOcrHandlers, env)).resolves.toBeUndefined();
    clock.at = 1_500;
    await expect(interpret(check, ortOcrHandlers, env)).rejects.toThrow("タイムアウト");
  });
});
