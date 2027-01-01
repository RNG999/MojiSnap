import { afterEach, describe, expect, it, vi } from "vitest";
import { createThumbnailDataUrl } from "./canvas";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("offscreen canvas boundary helpers", () => {
  it("returns no thumbnail for a zero-sized source canvas", () => {
    vi.stubGlobal("document", { createElement: () => ({ width: 0, height: 100 }) });
    const emptyCanvas = document.createElement("canvas");
    expect(createThumbnailDataUrl(emptyCanvas)).toEqual({ kind: "nothing" });
  });

  it("downscales thumbnail to fit maxEdge while preserving aspect ratio", () => {
    const drawImage = vi.fn();
    const createdCanvas = {
      width: 0,
      height: 0,
      getContext: () => ({
        imageSmoothingEnabled: false,
        imageSmoothingQuality: "low",
        drawImage,
      }),
      toDataURL: () => "data:image/jpeg;base64,OK==",
    };
    vi.stubGlobal("document", {
      createElement: vi
        .fn()
        .mockReturnValueOnce({ width: 1920, height: 960 })
        .mockReturnValue(createdCanvas),
    });

    const source = document.createElement("canvas");
    const url = createThumbnailDataUrl(source, 960);

    expect(url).toEqual({ kind: "just", value: "data:image/jpeg;base64,OK==" });
    expect(createdCanvas.width).toBe(960);
    expect(createdCanvas.height).toBe(480);
    expect(drawImage).toHaveBeenCalledWith(source, 0, 0, 1920, 960, 0, 0, 960, 480);
  });
});
