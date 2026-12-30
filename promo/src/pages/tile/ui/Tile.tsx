import { SAMPLE_PARAGRAPHS, STYLE_TOKENS } from "../../../shared/config";
import { just, NOOP } from "../../../shared/lib";
import {
  BrowserFrame,
  Cursor,
  SLIDE_VIEWPORT,
  SamplePassage,
  SelectionOverlay,
  StudioCanvas,
} from "../../../shared/ui";

const TILE_CAPTURE_RECT = { x: 270, y: 66, width: 528, height: 536 } as const;
const TILE_BROWSER_SCALE = 0.34;
const TILE_BROWSER_WIDTH = 1152;
const TILE_BROWSER_HEIGHT = 620;

export function TileSlide() {
  return (
    <StudioCanvas
      style={{
        display: "flex",
        flexDirection: "column",
        padding: "18px 24px 0",
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "baseline",
          gap: 12,
          flexShrink: 0,
          zIndex: 2,
        }}
      >
        <div>
          <h1
            style={{
              fontFamily: STYLE_TOKENS.fontSerif,
              fontSize: 22,
              fontWeight: 600,
              letterSpacing: "-0.02em",
              lineHeight: 1.15,
              margin: 0,
              color: STYLE_TOKENS.ink,
            }}
          >
            MojiSnap
          </h1>
          <p
            style={{
              fontSize: 10.5,
              color: STYLE_TOKENS.inkMuted,
              margin: "4px 0 0",
            }}
          >
            選んだ範囲を、そのまま文字に
          </p>
        </div>
      </div>

      <div
        style={{
          marginTop: 14,
          width: TILE_BROWSER_WIDTH * TILE_BROWSER_SCALE,
          height: TILE_BROWSER_HEIGHT * TILE_BROWSER_SCALE,
          overflow: "hidden",
          flexShrink: 0,
          zIndex: 2,
        }}
      >
        <div
          style={{
            width: TILE_BROWSER_WIDTH,
            height: TILE_BROWSER_HEIGHT,
            transform: `scale(${TILE_BROWSER_SCALE})`,
            transformOrigin: "top left",
          }}
        >
          <BrowserFrame
            viewport={SLIDE_VIEWPORT}
            overlay={
              <>
                <SelectionOverlay
                  dir="auto"
                  clipCount={3}
                  panelOpen
                  rect={just(TILE_CAPTURE_RECT)}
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
                  x={TILE_CAPTURE_RECT.x + TILE_CAPTURE_RECT.width}
                  y={TILE_CAPTURE_RECT.y + TILE_CAPTURE_RECT.height}
                  kind="crosshair"
                />
              </>
            }
            style={{
              width: "100%",
              height: "100%",
              borderRadius: "14px 14px 0 0",
            }}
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
          </BrowserFrame>
        </div>
      </div>
    </StudioCanvas>
  );
}
