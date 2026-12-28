import {
  AbsoluteFill,
  interpolate,
  Sequence,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { Shot1Hero } from "./shots/Shot1Hero";
import { Shot2Clipboard } from "./shots/Shot2Clipboard";
import { Shot3Security } from "./shots/Shot3Security";
import { Shot4Usage } from "./shots/Shot4Usage";
import { COLORS, FONT_STACK } from "./theme";

function FadeSlide({ children }: { readonly children: React.ReactNode }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const enter = spring({ frame, fps, config: { damping: 18, stiffness: 120 } });
  const opacity = interpolate(frame, [0, 12], [0, 1], { extrapolateRight: "clamp" });
  const y = interpolate(enter, [0, 1], [24, 0]);
  return (
    <AbsoluteFill style={{ opacity, transform: `translateY(${y}px)` }}>{children}</AbsoluteFill>
  );
}

export function MojiSnapPromo() {
  return (
    <AbsoluteFill style={{ background: COLORS.bg, fontFamily: FONT_STACK }}>
      <Sequence from={0} durationInFrames={115}>
        <FadeSlide>
          <Shot1Hero />
        </FadeSlide>
      </Sequence>
      <Sequence from={115} durationInFrames={115}>
        <FadeSlide>
          <Shot2Clipboard />
        </FadeSlide>
      </Sequence>
      <Sequence from={230} durationInFrames={110}>
        <FadeSlide>
          <Shot3Security />
        </FadeSlide>
      </Sequence>
      <Sequence from={340} durationInFrames={110}>
        <FadeSlide>
          <Shot4Usage />
        </FadeSlide>
      </Sequence>
    </AbsoluteFill>
  );
}
