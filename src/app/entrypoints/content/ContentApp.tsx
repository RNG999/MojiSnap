import { themeClass } from "../../../shared/ui";
import { ClipboardPanel } from "../../../widgets/clipboard";
import { SelectionOverlay } from "../../../widgets/overlay";
import { ToastStack, type ToastOffset } from "../../../widgets/toast";
import type { ContentMsg } from "../../model/content/msg";
import type { ContentModel } from "../../model/content/state";

interface AppProps {
  readonly model: ContentModel;
  readonly dispatch: (msg: ContentMsg) => void;
}

function resolveToastOffset(model: ContentModel): ToastOffset {
  if (model.panel !== "overlay") {
    return "none";
  }
  return model.overlay.panelOpen ? "panel" : "pill";
}

export function App({ model, dispatch }: AppProps) {
  return (
    <div className={themeClass}>
      {model.panel === "overlay" && (
        <SelectionOverlay
          dir={model.dir}
          historyCount={model.historyItems.length}
          panelOpen={model.overlay.panelOpen}
          dragging={model.overlay.dragging}
          guide={model.overlay.guide}
          rect={model.overlay.rect}
          onChangeDir={(dir) => dispatch({ kind: "ChangeDir", dir })}
          onTogglePanel={() => dispatch({ kind: "OverlayTogglePanel" })}
          onPointerDown={(x, y) => dispatch({ kind: "OverlayPointerDown", x, y })}
          onPointerMove={(x, y) => dispatch({ kind: "OverlayPointerMove", x, y })}
          onPointerUp={(x, y) =>
            dispatch({
              kind: "OverlayPointerUp",
              x,
              y,
              viewportWidth: window.innerWidth,
              viewportHeight: window.innerHeight,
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
        hidden={model.toastHiddenForCapture || model.panel === "clipboard"}
        offset={resolveToastOffset(model)}
        onCancel={(jobId) => dispatch({ kind: "CancelJob", jobId })}
        onClickOk={(id) => dispatch({ kind: "ClickOkToast", id })}
      />

      {model.panel === "clipboard" && (
        <ClipboardPanel
          items={model.historyItems}
          runningJobs={model.runningJobs}
          joinSepId={model.joinSepId}
          visible
          selectedIds={model.clipboard.selectedIds}
          previewId={model.clipboard.previewId}
          removingIds={model.clipboard.removingIds}
          copiedId={model.clipboard.copiedId}
          joinCopiedChars={model.clipboard.joinCopiedChars}
          zoomedImg={model.clipboard.zoomedImg}
          onChangeJoinSep={(joinSepId) => dispatch({ kind: "ChangeJoinSep", joinSepId })}
          onCancelJob={(jobId) => dispatch({ kind: "CancelJob", jobId })}
          onDeleteItem={(id) => dispatch({ kind: "DeleteHistoryItem", id })}
          onClearAll={() => dispatch({ kind: "ClearHistory" })}
          onStartOcr={() => dispatch({ kind: "OpenOverlay" })}
          onClose={() => dispatch({ kind: "CloseClipboard" })}
          onToggleSelect={(id) => dispatch({ kind: "ClipboardToggleSelect", id })}
          onClearSelection={() => dispatch({ kind: "ClipboardClearSelection" })}
          onTogglePreview={(id) => dispatch({ kind: "ClipboardTogglePreview", id })}
          onClosePreview={() => dispatch({ kind: "ClipboardClosePreview" })}
          onCopyOne={(item) => dispatch({ kind: "ClipboardCopyOne", item })}
          onJoinCopy={() => dispatch({ kind: "ClipboardJoinCopy" })}
          onZoom={(src) => dispatch({ kind: "ClipboardZoom", src })}
          onCloseZoom={() => dispatch({ kind: "ClipboardCloseZoom" })}
        />
      )}
    </div>
  );
}
