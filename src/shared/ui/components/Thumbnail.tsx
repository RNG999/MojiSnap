import type { SafeImageDataUrl } from "../../model";

export interface ThumbnailProps {
  readonly src: SafeImageDataUrl;
  readonly className: string;
  readonly stopPropagation?: boolean;
  readonly onZoom: (src: string) => void;
}

export function Thumbnail({ src, className, stopPropagation = false, onZoom }: ThumbnailProps) {
  return (
    <img
      src={src}
      alt=""
      title="クリックして拡大"
      aria-label="画像を拡大"
      draggable={false}
      onClick={(e) => {
        if (stopPropagation) {
          e.stopPropagation();
        }
        onZoom(src);
      }}
      className={className}
    />
  );
}
