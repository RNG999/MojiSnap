import { just, nothing } from "../../../shared/model";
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
  readonly dispatch: (msg: ContentMsg) => void;
}

export function ContentApp({
  model,
  now,
  viewportWidth,
  viewportHeight,
  dispatch,
}: ContentAppProps) {
  return (
    <div className={themeClass}>
      {model.panel.kind === "overlay" && (
        <SelectionOverlay
          dir={model.dir}
          clipCount={model.clips.length}
          panelOpen={model.panel.panelOpen}
          dragging={model.panel.drag.kind === "dragging"}
          guide={model.panel.guide}
          rect={model.panel.drag.kind === "dragging" ? just(model.panel.drag.rect) : nothing()}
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
      )}

      <ToastStack
        items={model.toasts}
        hidden={model.toastHiddenForCapture || model.panel.kind === "clipboard"}
        onCancel={(jobId) => dispatch({ kind: "CancelJob", jobId })}
        onClickOk={(id) => dispatch({ kind: "ClickOkToast", id })}
      />

      {model.panel.kind === "clipboard" && (
        <ClipboardPanel
          items={model.clips}
          runningJobs={model.runningJobs}
          copySepId={model.copySepId}
          now={now}
          visible
          searchQuery={model.panel.searchQuery}
          focusedId={model.panel.focusedId}
          selectedIds={model.panel.selectedIds}
          previewId={model.panel.previewId}
          removingIds={model.panel.removingIds}
          copiedId={model.panel.copiedId}
          batchCopiedChars={model.panel.batchCopiedChars}
          zoomedThumbnail={model.panel.zoomedThumbnail}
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
          onTogglePreview={(id) => dispatch({ kind: "ClipboardTogglePreview", id })}
          onClosePreview={() => dispatch({ kind: "ClipboardClosePreview" })}
          onCopyOne={(item) => dispatch({ kind: "ClipboardCopyOne", item })}
          onBatchCopy={() => dispatch({ kind: "ClipboardBatchCopy" })}
          onZoom={(src) => dispatch({ kind: "ClipboardZoom", src })}
          onCloseZoom={() => dispatch({ kind: "ClipboardCloseZoom" })}
        />
      )}
    </div>
  );
}
