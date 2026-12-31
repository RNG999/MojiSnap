import type { ReactNode } from "react";
import { asJobId, just, matchKind, nothing, type Dispatch } from "../../../shared/model";
import { themeClass } from "../../../shared/ui";
import { ClipboardPanel } from "../../../widgets/clipboard";
import { SelectionOverlay } from "../../../widgets/overlay";
import { ToastStack } from "../../../widgets/toast";
import type { ContentMsg } from "../../model/content/msg";
import type { ContentModel } from "../../model/content/state";

interface ContentAppProps {
  readonly model: ContentModel;
  readonly now: number;
  readonly viewportWidth: number;
  readonly viewportHeight: number;
  readonly dispatch: Dispatch<ContentMsg>;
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
      <SelectionOverlay<ContentMsg>
        dir={model.dir}
        clipCount={model.clips.length}
        panelOpen={panel.panelOpen}
        dragging={panel.drag.kind === "dragging"}
        guide={panel.guide}
        rect={panel.drag.kind === "dragging" ? just(panel.drag.rect) : nothing()}
        viewportHeight={viewportHeight}
        dispatch={dispatch}
        onChangeDir={(dir) => ({ kind: "ChangeDir", dir })}
        onTogglePanel={{ kind: "OverlayTogglePanel" }}
        onPointerDown={(x, y) => ({ kind: "OverlayPointerDown", x, y })}
        onPointerMove={(x, y) => ({ kind: "OverlayPointerMove", x, y })}
        onPointerUp={(x, y) => ({
          kind: "OverlayPointerUp",
          x,
          y,
          viewportWidth,
          viewportHeight,
        })}
        onPointerCancel={{ kind: "OverlayPointerCancel" }}
        onHideGuide={{ kind: "OverlayHideGuide" }}
        onOpenClipboard={{ kind: "OpenClipboard" }}
        onClose={{ kind: "CloseOverlay" }}
      />
    ),
    clipboard: (panel) => (
      <ClipboardPanel<ContentMsg>
        items={model.clips}
        runningJobs={model.runningJobs}
        copySepId={model.copySepId}
        now={now}
        visible
        searchQuery={panel.searchQuery}
        focusedId={panel.focusedId}
        selectedIds={panel.selectedIds}
        previewId={panel.previewId}
        removingIds={panel.removingIds}
        copiedId={panel.copiedId}
        batchCopiedChars={panel.batchCopiedChars}
        zoomedThumbnail={panel.zoomedThumbnail}
        dispatch={dispatch}
        onChangeSearch={(query) => ({ kind: "ClipboardSearchChanged", query })}
        onClearSearch={{ kind: "ClipboardClearSearch" }}
        onChangeCopySep={(copySepId) => ({ kind: "ChangeCopySep", copySepId })}
        onCancelJob={(jobId) => ({ kind: "CancelJob", jobId })}
        onDeleteItem={(id) => ({ kind: "DeleteClip", id })}
        onClearAll={{ kind: "ClearClips" }}
        onStartOcr={{ kind: "OpenOverlay" }}
        onClose={{ kind: "CloseClipboard" }}
        onToggleSelect={(id) => ({ kind: "ClipboardToggleSelect", id })}
        onClearSelection={{ kind: "ClipboardClearSelection" }}
        onFocusItem={(id) => ({ kind: "ClipboardFocusItem", id })}
        onTogglePreview={(id) => ({ kind: "ClipboardTogglePreview", id })}
        onClosePreview={{ kind: "ClipboardClosePreview" }}
        onCopyOne={(item) => ({ kind: "ClipboardCopyOne", item })}
        onBatchCopy={{ kind: "ClipboardBatchCopy" }}
        onZoom={(src) => ({ kind: "ClipboardZoom", src })}
        onCloseZoom={{ kind: "ClipboardCloseZoom" }}
      />
    ),
  });
}

function renderToasts({ model, dispatch }: ContentAppProps): ReactNode {
  return (
    <ToastStack<ContentMsg>
      items={model.toasts}
      hidden={model.toastHiddenForCapture || model.panel.kind === "clipboard"}
      dispatch={dispatch}
      onCancel={(toastId) => ({ kind: "CancelJob", jobId: asJobId(toastId) })}
      onClickOk={(id) => ({ kind: "ClickOkToast", id })}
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
