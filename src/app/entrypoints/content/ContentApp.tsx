import { useSyncExternalStore } from "react";
import type { RunningProgram } from "../../../shared/api";
import type { Rect } from "../../../shared/model";
import { themeClass } from "../../../shared/ui";
import { ClipboardPanel } from "../../../widgets/clipboard";
import { SelectionOverlay } from "../../../widgets/overlay";
import { ToastStack } from "../../../widgets/toast";
import type { ContentMsg } from "../../model/content/msg";
import type { ContentModel } from "../../model/content/state";

interface AppProps {
  readonly program: RunningProgram<ContentModel, ContentMsg>;
}

function overlapsToastArea(rect: Rect, toastCount: number): boolean {
  const toastLeft = window.innerWidth - 280;
  const toastTop = window.innerHeight - Math.max(84, toastCount * 44 + 44);
  return rect.x + rect.width > toastLeft && rect.y + rect.height > toastTop;
}

export function App({ program }: AppProps) {
  const model = useSyncExternalStore(program.subscribe, program.getState);
  const { dispatch } = program;

  return (
    <div className={themeClass}>
      {model.panel === "overlay" && (
        <SelectionOverlay
          dir={model.dir}
          historyCount={model.historyItems.length}
          onChangeDir={(dir) => dispatch({ kind: "ChangeDir", dir })}
          onSelectRect={(rect) =>
            dispatch({
              kind: "SelectRect",
              rect,
              overlapsToast: overlapsToastArea(rect, model.toasts.length),
            })
          }
          onOpenClipboard={() => dispatch({ kind: "OpenClipboard" })}
          onClose={() => dispatch({ kind: "CloseOverlay" })}
        />
      )}

      <ToastStack
        items={model.toasts}
        hidden={model.toastHiddenForCapture || model.panel === "clipboard"}
        onCancel={(jobId) => dispatch({ kind: "CancelJob", jobId })}
        onClickOk={(id) => dispatch({ kind: "ClickOkToast", id })}
      />

      {model.panel === "clipboard" && (
        <ClipboardPanel
          items={model.historyItems}
          runningJobs={model.runningJobs}
          joinSepId={model.joinSepId}
          onChangeJoinSep={(joinSepId) => dispatch({ kind: "ChangeJoinSep", joinSepId })}
          onCancelJob={(jobId) => dispatch({ kind: "CancelJob", jobId })}
          onDeleteItem={(id) => dispatch({ kind: "DeleteHistoryItem", id })}
          onClearAll={() => dispatch({ kind: "ClearHistory" })}
          onStartOcr={() => dispatch({ kind: "OpenOverlay" })}
          onClose={() => dispatch({ kind: "CloseClipboard" })}
        />
      )}
    </div>
  );
}
