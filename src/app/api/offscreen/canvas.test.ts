import { describe, expect, it, vi } from "vitest";
import { createThumbnailDataUrl, type NeedsDocument } from "./canvas";

/** Node has no canvas: the stand-in for the source is what a stand-in document creates. */
function sourceCanvas(width: number, height: number): HTMLCanvasElement {
  return vi.fn().mockReturnValue({ width, height })();
}

describe("offscreen canvas boundary helpers", () => {
  it("returns no thumbnail for a zero-sized source canvas", () => {
    const createElement = vi.fn();
    const env: NeedsDocument = { document: { createElement } };
    expect(createThumbnailDataUrl(sourceCanvas(0, 100), 960, env)).toEqual({ kind: "nothing" });
    expect(createElement).not.toHaveBeenCalled();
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
    const env: NeedsDocument = {
      document: { createElement: vi.fn().mockReturnValue(createdCanvas) },
    };

    const source = sourceCanvas(1920, 960);
    const url = createThumbnailDataUrl(source, 960, env);

    expect(url).toEqual({ kind: "just", value: "data:image/jpeg;base64,OK==" });
    expect(createdCanvas.width).toBe(960);
    expect(createdCanvas.height).toBe(480);
    expect(drawImage).toHaveBeenCalledWith(source, 0, 0, 1920, 960, 0, 0, 960, 480);
  });
});
