import type { ReactNode } from "react";
import { matchKind, relayDispatch, type Dispatch } from "../../../shared/model";
import { themeClass } from "../../../shared/ui";
import { ClipboardPanel } from "../../../widgets/clipboard";
import { SelectionOverlay } from "../../../widgets/overlay";
import { ToastStack } from "../../../widgets/toast";
import type { ContentMsg } from "../model/msg";
import type { ContentModel } from "../model/state";
import {
  clipboardWire,
  overlayWire,
  toastWire,
  type ClipboardScene,
  type OverlayScene,
} from "./viewWires";

interface ContentAppProps {
  readonly model: ContentModel;
  readonly now: number;
  readonly viewportWidth: number;
  readonly viewportHeight: number;
  readonly dispatch: Dispatch<ContentMsg>;
}

interface OverlayProps {
  readonly scene: OverlayScene;
  readonly dispatch: Dispatch<ContentMsg>;
}

interface ClipboardProps {
  readonly scene: ClipboardScene;
  readonly dispatch: Dispatch<ContentMsg>;
}

function Overlay({ scene, dispatch }: OverlayProps): ReactNode {
  const shown = overlayWire.show(scene);
  return (
    <SelectionOverlay
      dir={shown.dir}
      clipCount={shown.clipCount}
      panelOpen={shown.panelOpen}
      dragging={shown.dragging}
      guide={shown.guide}
      rect={shown.rect}
      viewportHeight={shown.viewportHeight}
      dispatch={relayDispatch(dispatch, (own) => overlayWire.send(scene, own))}
    />
  );
}

function Clipboard({ scene, dispatch }: ClipboardProps): ReactNode {
  const shown = clipboardWire.show(scene);
  return (
    <ClipboardPanel
      items={shown.items}
      runningJobs={shown.runningJobs}
      copySepId={shown.copySepId}
      now={shown.now}
      visible={shown.visible}
      searchQuery={shown.searchQuery}
      focusedId={shown.focusedId}
      selectedIds={shown.selectedIds}
      previewId={shown.previewId}
      removingIds={shown.removingIds}
      copiedId={shown.copiedId}
      batchCopiedChars={shown.batchCopiedChars}
      zoomedThumbnail={shown.zoomedThumbnail}
      dispatch={relayDispatch(dispatch, (own) => clipboardWire.send(scene, own))}
    />
  );
}

function renderPanel({
  model,
  now,
  viewportWidth,
  viewportHeight,
  dispatch,
}: ContentAppProps): ReactNode {
  return matchKind<ContentModel["panel"], ReactNode>(model.panel, {
    closed: () => undefined,
    overlay: (panel) => (
      <Overlay scene={{ model, panel, viewportWidth, viewportHeight }} dispatch={dispatch} />
    ),
    clipboard: (panel) => <Clipboard scene={{ model, panel, now }} dispatch={dispatch} />,
  });
}

function renderToasts({ model, dispatch }: ContentAppProps): ReactNode {
  const { items, hidden } = toastWire.show(model);
  return (
    <ToastStack
      items={items}
      hidden={hidden}
      dispatch={relayDispatch(dispatch, (own) => toastWire.send(model, own))}
    />
  );
}

export function ContentApp(props: ContentAppProps) {
  return (
    <div className={themeClass}>
      {renderPanel(props)}

      {renderToasts(props)}
    </div>
  );
}
