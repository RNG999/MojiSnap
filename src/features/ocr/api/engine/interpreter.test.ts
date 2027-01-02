import { describe, expect, it } from "vitest";
import { interpret } from "../../../../shared/api";
import { bind, perform, pure } from "../../../../shared/model";
import type { OcrSignature } from "../../model/signature";
import { ortOcrHandlers } from "./interpreter";

type Reads = Pick<OcrSignature, "ReadCancelled" | "ReadNow">;

describe("ortOcrHandlers", () => {
  it("reads whether the job is cancelled and the clock, and decides nothing", async () => {
    const both = bind(perform<Reads, "ReadCancelled">({ kind: "ReadCancelled" }), (cancelled) =>
      bind(perform<Reads, "ReadNow">({ kind: "ReadNow" }), (now) => pure({ cancelled, now })),
    );
    const env = { isCancelled: () => true, Date: { now: () => 1_500 } };
    expect(await interpret(both, ortOcrHandlers, env)).toEqual({ cancelled: true, now: 1_500 });
  });
});
