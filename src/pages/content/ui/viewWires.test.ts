import { expect, it } from "vitest";
import { asJobId } from "../../../shared/model";
import {
  INITIAL_CLIPBOARD_PANEL,
  INITIAL_CONTENT_MODEL,
  INITIAL_OVERLAY_PANEL,
} from "../model/state";
import { clipboardWire, overlayWire, toastWire } from "./viewWires";

it("hides the toasts while the clipboard panel is open", () => {
  expect(toastWire.show(INITIAL_CONTENT_MODEL).hidden).toBe(false);
  expect(toastWire.show({ ...INITIAL_CONTENT_MODEL, panel: INITIAL_CLIPBOARD_PANEL }).hidden).toBe(
    true,
  );
});

it("means a toast's own messages as the content page's", () => {
  expect(toastWire.send(INITIAL_CONTENT_MODEL, { kind: "Cancel", id: "job-1" })).toEqual({
    kind: "CancelJob",
    jobId: asJobId("job-1"),
  });
  expect(toastWire.send(INITIAL_CONTENT_MODEL, { kind: "ClickOk", id: "t" })).toEqual({
    kind: "ClickOkToast",
    id: "t",
  });
});

it("shows the overlay the viewport the model holds", () => {
  const scene = {
    model: { ...INITIAL_CONTENT_MODEL, viewport: { width: 800, height: 600 } },
    panel: INITIAL_OVERLAY_PANEL,
  };
  expect(overlayWire.show(scene).viewportHeight).toBe(600);
  expect(overlayWire.send(scene, { kind: "PointerUp", x: 1, y: 2 })).toEqual({
    kind: "OverlayPointerUp",
    x: 1,
    y: 2,
  });
  expect(overlayWire.show(scene).dragging).toBe(false);
});

it("means the clipboard panel's own messages as the content page's", () => {
  const scene = { model: { ...INITIAL_CONTENT_MODEL, now: 42 }, panel: INITIAL_CLIPBOARD_PANEL };
  expect(clipboardWire.send(scene, { kind: "StartOcr" })).toEqual({ kind: "OpenOverlay" });
  expect(clipboardWire.send(scene, { kind: "ChangeSearch", query: "q" })).toEqual({
    kind: "ClipboardSearchChanged",
    query: "q",
  });
  expect(clipboardWire.show(scene).visible).toBe(true);
  expect(clipboardWire.show(scene).now).toBe(42);
});
