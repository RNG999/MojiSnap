import { SAMPLE_PARAGRAPHS } from "../../../shared/config";
import { just, NOOP } from "../../../shared/lib";
import { Cursor, Keycap, SamplePassage, SelectionOverlay, SlideLayout } from "../../../shared/ui";

// 1440x730 ビューポート内で 2〜3 段落目を綺麗に囲む座標
const CAPTURE_RECT = { x: 270, y: 66, width: 528, height: 536 } as const;

export function CaptureSlide() {
  return (
    <SlideLayout
      title="選んだ範囲を、そのまま文字に"
      subtitle="縦書きも横書きも、ドラッグするだけでテキスト化"
      right={
        <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
          <Keycap>Alt</Keycap>
          <span style={{ color: "#a8a29e", fontSize: 12 }}>+</span>
          <Keycap>Shift</Keycap>
          <span style={{ color: "#a8a29e", fontSize: 12 }}>+</span>
          <Keycap>C</Keycap>
        </div>
      }
      overlay={
        <>
          <SelectionOverlay
            dir="auto"
            clipCount={3}
            panelOpen
            rect={just(CAPTURE_RECT)}
            onChangeDir={NOOP}
            onOpenClipboard={NOOP}
            onTogglePanel={NOOP}
            onPointerDown={NOOP}
            onPointerMove={NOOP}
            onPointerUp={NOOP}
            onPointerCancel={NOOP}
            onHideGuide={NOOP}
            onClose={NOOP}
          />
          <Cursor
            x={CAPTURE_RECT.x + CAPTURE_RECT.width}
            y={CAPTURE_RECT.y + CAPTURE_RECT.height}
            kind="crosshair"
          />
        </>
      }
    >
      <SamplePassage
        paragraphs={SAMPLE_PARAGRAPHS}
        pageNumber="42"
        progressRatio={0.34}
        fontSize={27}
        height={496}
        gap={24}
        padding="84px 0 0 296px"
      />
    </SlideLayout>
  );
}
