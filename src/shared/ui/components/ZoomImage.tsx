export interface ZoomImageProps {
  readonly src: string;
  readonly className?: string;
  readonly stopPropagation?: boolean;
  readonly onZoom: (src: string) => void;
}

export function ZoomImage({ src, className, stopPropagation = false, onZoom }: ZoomImageProps) {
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
