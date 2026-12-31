import { just, nothing, type Maybe } from "../../../shared/model";

const OFFSCREEN_PATH = "offscreen.html";

export interface OffscreenNeeds {
  readonly chrome: {
    readonly runtime: {
      readonly getURL: (path: string) => string;
      readonly getContexts: (filter: {
        readonly contextTypes: ["OFFSCREEN_DOCUMENT"];
        readonly documentUrls: string[];
      }) => Promise<readonly unknown[]>;
    };
    readonly offscreen: {
      readonly createDocument: (parameters: {
        readonly url: string;
        readonly reasons: ["WORKERS", "CLIPBOARD"];
        readonly justification: string;
      }) => Promise<void>;
    };
  };
  readonly state: { creatingOffscreen: Maybe<Promise<void>> };
}

export async function ensureOffscreenDocument({ chrome, state }: OffscreenNeeds): Promise<void> {
  const url = chrome.runtime.getURL(OFFSCREEN_PATH);
  const contexts = await chrome.runtime.getContexts({
    contextTypes: ["OFFSCREEN_DOCUMENT"],
    documentUrls: [url],
  });
  if (contexts.length > 0) {
    return;
  }

  if (state.creatingOffscreen.kind === "just") {
    await state.creatingOffscreen.value;
    return;
  }

  const pending = chrome.offscreen
    .createDocument({
      url: OFFSCREEN_PATH,
      reasons: ["WORKERS", "CLIPBOARD"],
      justification: "Run NDLOCR-Lite ONNX Runtime Web inference and copy OCR text to clipboard.",
    })
    .catch((err: unknown) => {
      const message = err instanceof Error ? err.message : String(err);
      if (!message.includes("single offscreen document")) {
        throw err;
      }
    });
  state.creatingOffscreen = just(pending);

  try {
    await pending;
  } finally {
    state.creatingOffscreen = nothing();
  }
}
