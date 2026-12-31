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
      <SelectionOverlay
        dir={model.dir}
        clipCount={model.clips.length}
        panelOpen={panel.panelOpen}
        dragging={panel.drag.kind === "dragging"}
        guide={panel.guide}
        rect={panel.drag.kind === "dragging" ? just(panel.drag.rect) : nothing()}
        viewportHeight={viewportHeight}
        onChangeDir={(dir) => dispatch({ kind: "ChangeDir", dir })}
        onTogglePanel={() => dispatch({ kind: "OverlayTogglePanel" })}
        onPointerDown={(x, y) => dispatch({ kind: "OverlayPointerDown", x, y })}
        onPointerMove={(x, y) => dispatch({ kind: "OverlayPointerMove", x, y })}
        onPointerUp={(x, y) =>
          dispatch({
            kind: "OverlayPointerUp",
            x,
            y,
            viewportWidth,
            viewportHeight,
          })
        }
        onPointerCancel={() => dispatch({ kind: "OverlayPointerCancel" })}
        onHideGuide={() => dispatch({ kind: "OverlayHideGuide" })}
        onOpenClipboard={() => dispatch({ kind: "OpenClipboard" })}
        onClose={() => dispatch({ kind: "CloseOverlay" })}
      />
    ),
    clipboard: (panel) => (
      <ClipboardPanel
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
        onChangeSearch={(query) => dispatch({ kind: "ClipboardSearchChanged", query })}
        onClearSearch={() => dispatch({ kind: "ClipboardClearSearch" })}
        onChangeCopySep={(copySepId) => dispatch({ kind: "ChangeCopySep", copySepId })}
        onCancelJob={(jobId) => dispatch({ kind: "CancelJob", jobId })}
        onDeleteItem={(id) => dispatch({ kind: "DeleteClip", id })}
        onClearAll={() => dispatch({ kind: "ClearClips" })}
        onStartOcr={() => dispatch({ kind: "OpenOverlay" })}
        onClose={() => dispatch({ kind: "CloseClipboard" })}
        onToggleSelect={(id) => dispatch({ kind: "ClipboardToggleSelect", id })}
        onClearSelection={() => dispatch({ kind: "ClipboardClearSelection" })}
        onFocusItem={(id) => dispatch({ kind: "ClipboardFocusItem", id })}
        onTogglePreview={(id) => dispatch({ kind: "ClipboardTogglePreview", id })}
        onClosePreview={() => dispatch({ kind: "ClipboardClosePreview" })}
        onCopyOne={(item) => dispatch({ kind: "ClipboardCopyOne", item })}
        onBatchCopy={() => dispatch({ kind: "ClipboardBatchCopy" })}
        onZoom={(src) => dispatch({ kind: "ClipboardZoom", src })}
        onCloseZoom={() => dispatch({ kind: "ClipboardCloseZoom" })}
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
