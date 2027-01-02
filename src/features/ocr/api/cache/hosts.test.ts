import { describe, expect, expectTypeOf, it, vi } from "vitest";
import type { AssetUrl } from "../../config/assets";
import { restrictToAssetHosts } from "./hosts";

const ALLOWED = "https://raw.githubusercontent.com/ndl-lab/ndlocr-lite/2.0.0/src/x";

describe("restrictToAssetHosts", () => {
  it("passes an asset host on, with the url and the time limit it was given", async () => {
    const response = new Response("ok");
    const fetchAnyHost = vi.fn().mockResolvedValue(response);
    expect(await restrictToAssetHosts(fetchAnyHost)(ALLOWED, 1_000)).toBe(response);
    expect(fetchAnyHost.mock.calls).toEqual([[ALLOWED, 1_000]]);
  });

  it("does not take another host, a look-alike, or an unchecked string as an AssetUrl", () => {
    expectTypeOf<"https://lab.ndl.go.jp/dataset/x.onnx">().toExtend<AssetUrl>();
    expectTypeOf<"https://evil.example.com/model.onnx">().not.toExtend<AssetUrl>();
    expectTypeOf<"http://lab.ndl.go.jp/x">().not.toExtend<AssetUrl>();
    expectTypeOf<"https://raw.githubusercontent.com.evil.example/x">().not.toExtend<AssetUrl>();
    expectTypeOf<"https://raw.githubusercontent.com@evil.example/x">().not.toExtend<AssetUrl>();
    expectTypeOf<`https://${string}/x`>().not.toExtend<AssetUrl>();
    expectTypeOf<string>().not.toExtend<AssetUrl>();
  });

  it("never calls the fetch it wraps for a url of another host, scheme, or look-alike that got past the type", () => {
    const fetchAnyHost = vi.fn();
    const restricted = restrictToAssetHosts(fetchAnyHost);
    const refused = [
      "https://evil.example.com/model.onnx",
      ALLOWED.replace("https:", "http:"),
      "https://raw.githubusercontent.com.evil.example/x",
      "https://evil.example/raw.githubusercontent.com/x",
      "https://raw.githubusercontent.com@evil.example/x",
      "https://raw.githubusercontent.com",
      "https://raw.githubusercontent.com:8443/x",
      "https://user@raw.githubusercontent.com/x",
      "https:\\\\raw.githubusercontent.com/x",
      " https://raw.githubusercontent.com/x",
      "https:///raw.githubusercontent.com/x",
      "not a url",
    ];
    for (const url of refused) {
      expect(() => restricted(url, 1_000), url).toThrow("許可されていないアセット取得元です");
    }
    expect(fetchAnyHost).not.toHaveBeenCalled();
  });
});
