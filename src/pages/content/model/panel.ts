import type { WritingMode } from "../../../entities/ocr";
import { SETTINGS_STORAGE_KEY } from "../../../shared/config";
import { noCmd, withCmds, type Transition } from "../../../shared/model";
import type { ContentCmd } from "./cmd";
import {
  CLOSED_PANEL,
  INITIAL_CLIPBOARD_PANEL,
  INITIAL_OVERLAY_PANEL,
  type ContentModel,
} from "./state";

type Step = Transition<ContentModel, ContentCmd>;

export function openOverlay(model: ContentModel): Step {
  return withCmds({ ...model, panel: INITIAL_OVERLAY_PANEL }, [{ kind: "ocr:warm" }]);
}

export function toggleOverlay(model: ContentModel): Step {
  return model.panel.kind === "overlay"
    ? noCmd({ ...model, panel: CLOSED_PANEL })
    : openOverlay(model);
}

export function closeOverlay(model: ContentModel): Step {
  return noCmd(model.panel.kind === "overlay" ? { ...model, panel: CLOSED_PANEL } : model);
}

export function openClipboard(model: ContentModel): Step {
  return noCmd({ ...model, panel: INITIAL_CLIPBOARD_PANEL });
}

export function toggleClipboard(model: ContentModel): Step {
  return noCmd({
    ...model,
    panel: model.panel.kind === "clipboard" ? CLOSED_PANEL : INITIAL_CLIPBOARD_PANEL,
  });
}

export function closeClipboard(model: ContentModel): Step {
  return noCmd(model.panel.kind === "clipboard" ? { ...model, panel: CLOSED_PANEL } : model);
}

export function changeWritingMode(model: ContentModel, writingMode: WritingMode): Step {
  return withCmds({ ...model, writingMode }, [
    { kind: "WriteLocalExtensionStorage", items: { [SETTINGS_STORAGE_KEY]: { dir: writingMode } } },
  ]);
}
