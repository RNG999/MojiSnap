import { X } from "lucide-react";
import type { RunningJob } from "../../../entities/ocr";
import { just, maybe, nothing, type Maybe, type Dispatch } from "../../../shared/model";
import { Button, Icon, ProgressRing, Thumbnail } from "../../../shared/ui";
import * as styles from "./ClipboardPanel.css";
import type { ClipboardMsg } from "../model/msg";

interface RunningJobRowProps {
  readonly job: RunningJob;
  readonly dispatch: Dispatch<ClipboardMsg>;
}

function formatProgressPct(progress: number): Maybe<string> {
  const pct = Math.round(progress * 100);
  return pct > 0 ? just(`${pct}%`) : nothing();
}

export function RunningJobRow({ job, dispatch }: RunningJobRowProps) {
  const pctLabel = formatProgressPct(job.progress);

  return (
    <div className={styles.runningRow}>
      <span className={styles.runningIconSlot}>
        <ProgressRing progress={job.progress} size={16} />
      </span>
      {maybe(
        undefined,
        (src) => (
          <Thumbnail
            src={src}
            onZoom={(zoomed) => dispatch({ kind: "Zoom", src: zoomed })}
            className={styles.thumb}
          />
        ),
        job.thumb,
      )}
      <span className={styles.runningStatus}>{job.status}</span>
      {maybe(
        undefined,
        (label) => (
          <span className={styles.runningPct}>{label}</span>
        ),
        pctLabel,
      )}
      <Button
        title="このOCRをキャンセル"
        aria-label="キャンセル"
        onClick={() => dispatch({ kind: "CancelJob", jobId: job.id })}
        className={styles.iconBtn}
      >
        <Icon icon={X} size={15} />
      </Button>
    </div>
  );
}
