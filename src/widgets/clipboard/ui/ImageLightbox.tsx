import type { Dispatch } from "../../../shared/model";
import { X } from "lucide-react";
import { Button, Icon } from "../../../shared/ui";
import * as styles from "./ClipboardPanel.css";
import type { ClipboardMsg } from "../model/msg";

interface ImageLightboxProps {
  readonly src: string;
  readonly dispatch: Dispatch<ClipboardMsg>;
}

export function ImageLightbox({ src, dispatch }: ImageLightboxProps) {
  return (
    <div
      role="dialog"
      aria-label="画像プレビューを閉じる"
      onClick={() => dispatch({ kind: "CloseZoom" })}
      className={styles.lightboxBackdrop}
    >
      <Button
        title="閉じる (Esc)"
        aria-label="閉じる"
        onClick={(e) => {
          e.stopPropagation();
          dispatch({ kind: "CloseZoom" });
        }}
        className={styles.lightboxClose}
      >
        <Icon icon={X} size={18} />
      </Button>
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
