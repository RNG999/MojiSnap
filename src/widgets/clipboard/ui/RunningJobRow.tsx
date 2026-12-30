import { X } from "lucide-react";
import type { RunningJob } from "../../../entities/ocr";
import { fromNonEmpty, just, maybe, nothing, type JobId, type Maybe } from "../../../shared/model";
import { Button, Icon, ProgressRing, Thumbnail } from "../../../shared/ui";
import * as styles from "./ClipboardPanel.css";

interface RunningJobRowProps {
  readonly job: RunningJob;
  readonly onCancel: (jobId: JobId) => void;
  readonly onZoom: (src: string) => void;
}

function formatProgressPct(progress: number): Maybe<string> {
  const pct = Math.round(progress * 100);
  return pct > 0 ? just(`${pct}%`) : nothing();
}

export function RunningJobRow({ job, onCancel, onZoom }: RunningJobRowProps) {
  const thumb = fromNonEmpty(job.thumb);
  const pctLabel = formatProgressPct(job.progress);

  return (
    <div className={styles.runningRow}>
      <span className={styles.runningIconSlot}>
        <ProgressRing progress={job.progress} size={16} />
      </span>
      {maybe(
        undefined,
        (src) => (
          <Thumbnail src={src} onZoom={onZoom} className={styles.thumb} />
        ),
        thumb,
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
        onClick={() => onCancel(job.id)}
        className={styles.iconBtn}
      >
        <Icon icon={X} size={15} />
      </Button>
    </div>
  );
}
