import { X } from "lucide-react";
import { vars } from "../../../shared/ui";
import * as styles from "./ClipboardPanel.css";

interface ImageLightboxProps {
  readonly src: string;
  readonly onClose: () => void;
}

export function ImageLightbox({ src, onClose }: ImageLightboxProps) {
  return (
    <div onClick={onClose} className={styles.lightboxBackdrop}>
      <button
        type="button"
        title="閉じる (Esc)"
        aria-label="閉じる"
        onClick={(e) => {
          e.stopPropagation();
          onClose();
        }}
        className={styles.lightboxClose}
      >
        <X size={18} strokeWidth={vars.icon.stroke.base} />
      </button>
      <img
        src={src}
        alt=""
        draggable={false}
        onClick={(e) => e.stopPropagation()}
        className={styles.lightboxImg}
      />
    </div>
  );
}
