import { X } from "lucide-react";
import type { RunningJob } from "../../../entities/ocr";
import type { JobId } from "../../../shared/model";
import { Button, Icon, ProgressRing, ZoomImage } from "../../../shared/ui";
import * as styles from "./ClipboardPanel.css";

interface RunningJobRowProps {
  readonly job: RunningJob;
  readonly onCancel: (jobId: JobId) => void;
  readonly onZoom: (src: string) => void;
}

export function RunningJobRow({ job, onCancel, onZoom }: RunningJobRowProps) {
  const pct = Math.round(job.progress * 100);

  return (
    <div className={styles.runningRow}>
      <span className={styles.runningIconSlot}>
        <ProgressRing progress={job.progress} size={16} />
      </span>
      {job.thumb && <ZoomImage src={job.thumb} onZoom={onZoom} className={styles.thumb} />}
      <span className={styles.runningStatus}>{job.status}</span>
      {pct > 0 && <span className={styles.runningPct}>{pct}%</span>}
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
