import { X } from "lucide-react";
import type { RunningJob } from "../../../entities/ocr";
import type { JobId } from "../../../shared/model";
import * as styles from "./ClipboardPanel.css";

const RING_CIRCUMFERENCE = 2 * Math.PI * 5.5;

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
        <svg
          className={
            job.progress > 0
              ? styles.runningRing
              : `${styles.runningRing} ${styles.runningRingIndeterminate}`
          }
          width="16"
          height="16"
          viewBox="0 0 14 14"
          fill="none"
        >
          <circle cx="7" cy="7" r="5.5" stroke="rgba(255,255,255,0.18)" strokeWidth="1.6" />
          <circle
            className={styles.runningRingFill}
            cx="7"
            cy="7"
            r="5.5"
            stroke="#e4e4e7"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeDasharray={RING_CIRCUMFERENCE.toFixed(2)}
            strokeDashoffset={(
              RING_CIRCUMFERENCE * (job.progress > 0 ? 1 - job.progress : 0.72)
            ).toFixed(2)}
          />
        </svg>
      </span>
      {job.thumb && (
        <img
          src={job.thumb}
          alt=""
          title="クリックして拡大"
          draggable={false}
          onClick={() => onZoom(job.thumb)}
          className={styles.thumb}
        />
      )}
      <span className={styles.runningStatus}>{job.status}</span>
      {pct > 0 && <span className={styles.runningPct}>{pct}%</span>}
      <button
        type="button"
        title="このOCRをキャンセル"
        aria-label="キャンセル"
        onClick={() => onCancel(job.id)}
        className={styles.iconBtn}
      >
        <X size={15} strokeWidth={2} />
      </button>
    </div>
  );
}
