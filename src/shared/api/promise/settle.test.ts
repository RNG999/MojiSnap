import { describe, expect, it } from "vitest";
import { err, ok } from "../../model";
import { settle } from "./settle";

describe("settle", () => {
  it("answers ok with the value, and err with the message of what was thrown", async () => {
    expect(await settle(async () => 3)).toEqual(ok(3));
    expect(await settle(() => Promise.reject(new Error("denied")))).toEqual(err("denied"));
    expect(await settle(() => Promise.reject("plain"))).toEqual(err("plain"));
  });
});
