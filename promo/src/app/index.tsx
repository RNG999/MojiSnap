import { Composition, Still, registerRoot } from "remotion";
import { CaptureSlide } from "../pages/capture";
import { ClipboardSlide } from "../pages/clipboard";
import { ColumnsSlide } from "../pages/columns";
import { TileSlide } from "../pages/tile";
import { PromoVideo } from "../pages/video";

function PromoRoot() {
  return (
    <>
      <Composition
        id="Promo"
        component={PromoVideo}
        durationInFrames={570}
        fps={30}
        width={1920}
        height={1080}
      />
      <Still id="Capture" component={CaptureSlide} width={1280} height={800} />
      <Still id="Clipboard" component={ClipboardSlide} width={1280} height={800} />
      <Still id="Columns" component={ColumnsSlide} width={1280} height={800} />
      <Still id="Tile" component={TileSlide} width={440} height={280} />
    </>
  );
}

registerRoot(PromoRoot);
