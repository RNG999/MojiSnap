import { Composition, Still } from "remotion";
import { MojiSnapPromo } from "./MojiSnapPromo";
import { Shot1Hero } from "./shots/Shot1Hero";
import { Shot2Clipboard } from "./shots/Shot2Clipboard";
import { Shot3Security } from "./shots/Shot3Security";
import { Shot4Usage } from "./shots/Shot4Usage";

export function RemotionRoot() {
  return (
    <>
      <Composition
        id="MojiSnapPromo"
        component={MojiSnapPromo}
        durationInFrames={450}
        fps={30}
        width={1920}
        height={1080}
      />
      <Still id="Shot1Hero" component={Shot1Hero} width={1280} height={800} />
      <Still id="Shot2Clipboard" component={Shot2Clipboard} width={1280} height={800} />
      <Still id="Shot3Security" component={Shot3Security} width={1280} height={800} />
      <Still id="Shot4Usage" component={Shot4Usage} width={1280} height={800} />
    </>
  );
}
