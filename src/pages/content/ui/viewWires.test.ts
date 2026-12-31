import { expect, it } from "vitest";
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

it("shows the overlay the viewport the model holds", () => {
  const scene = {
    model: { ...INITIAL_CONTENT_MODEL, viewport: { width: 800, height: 600 } },
    panel: INITIAL_OVERLAY_PANEL,
  };
  expect(overlayWire.show(scene).viewportHeight).toBe(600);
  expect(overlayWire.show(scene).dragging).toBe(false);
});

it("shows the clipboard panel the time the model holds", () => {
  const scene = { model: { ...INITIAL_CONTENT_MODEL, now: 42 }, panel: INITIAL_CLIPBOARD_PANEL };
  expect(clipboardWire.show(scene).visible).toBe(true);
  expect(clipboardWire.show(scene).now).toBe(42);
});

it("sends a view's own message on as it is, under the view's name", () => {
  const overlay = { model: INITIAL_CONTENT_MODEL, panel: INITIAL_OVERLAY_PANEL };
  const clipboard = { model: INITIAL_CONTENT_MODEL, panel: INITIAL_CLIPBOARD_PANEL };
  expect(overlayWire.send(overlay, { kind: "Close" })).toEqual({
    kind: "Overlay",
    msg: { kind: "Close" },
  });
  expect(clipboardWire.send(clipboard, { kind: "Close" })).toEqual({
    kind: "Clipboard",
    msg: { kind: "Close" },
  });
  expect(toastWire.send(INITIAL_CONTENT_MODEL, { kind: "ClickOk", id: "t" })).toEqual({
    kind: "Toast",
    msg: { kind: "ClickOk", id: "t" },
  });
});
