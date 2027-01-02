import type { ReactNode } from "react";
import { matchKind, relayDispatch, type Dispatch } from "../../../shared/model";
import { themeClass } from "../../../shared/ui";
import { ClipPanel } from "../../../widgets/clips";
import { SelectionOverlay } from "../../../widgets/overlay";
import { ToastStack } from "../../../widgets/toast";
import type { ContentMsg } from "../model/msg";
import type { ContentModel } from "../model/state";
import {
  clipPanelWire,
  overlayWire,
  toastWire,
  type ClipPanelScene,
  type OverlayScene,
} from "./viewWires";

interface ContentAppProps {
  readonly model: ContentModel;
  readonly dispatch: Dispatch<ContentMsg>;
}

interface OverlayProps {
  readonly scene: OverlayScene;
  readonly dispatch: Dispatch<ContentMsg>;
}

interface ClipsProps {
  readonly scene: ClipPanelScene;
  readonly dispatch: Dispatch<ContentMsg>;
}

function Overlay({ scene, dispatch }: OverlayProps): ReactNode {
  return (
    <SelectionOverlay
      shown={overlayWire.show(scene)}
      dispatch={relayDispatch(dispatch, (own) => overlayWire.send(scene, own))}
    />
  );
}

function Clips({ scene, dispatch }: ClipsProps): ReactNode {
  return (
    <ClipPanel
      shown={clipPanelWire.show(scene)}
      dispatch={relayDispatch(dispatch, (own) => clipPanelWire.send(scene, own))}
    />
  );
}

function renderPanel({ model, dispatch }: ContentAppProps): ReactNode {
  return matchKind<ContentModel["panel"], ReactNode>(model.panel, {
    closed: () => undefined,
    overlay: (panel) => <Overlay scene={{ model, panel }} dispatch={dispatch} />,
    clips: (panel) => <Clips scene={{ model, panel }} dispatch={dispatch} />,
  });
}

function renderToasts({ model, dispatch }: ContentAppProps): ReactNode {
  return (
    <ToastStack
      shown={toastWire.show(model)}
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
