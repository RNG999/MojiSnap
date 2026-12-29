import { just, nothing, type Maybe } from "../../../shared/model";

const OFFSCREEN_PATH = "offscreen.html";

let creatingOffscreen: Maybe<Promise<void>> = nothing();

export async function ensureOffscreenDocument(): Promise<void> {
  const url = chrome.runtime.getURL(OFFSCREEN_PATH);
  const contexts = await chrome.runtime.getContexts({
    contextTypes: [chrome.runtime.ContextType.OFFSCREEN_DOCUMENT],
    documentUrls: [url],
  });
  if (contexts.length > 0) {
    return;
  }

  if (creatingOffscreen.kind === "just") {
    await creatingOffscreen.value;
    return;
  }

  const pending = chrome.offscreen
    .createDocument({
      url: OFFSCREEN_PATH,
      reasons: [chrome.offscreen.Reason.WORKERS, chrome.offscreen.Reason.CLIPBOARD],
      justification: "Run NDLOCR-Lite ONNX Runtime Web inference and copy OCR text to clipboard.",
    })
    .catch((err: unknown) => {
      const message = err instanceof Error ? err.message : String(err);
      if (!message.includes("single offscreen document")) {
        throw err;
      }
    });
  creatingOffscreen = just(pending);

  try {
    await pending;
  } finally {
    creatingOffscreen = nothing();
  }
}
