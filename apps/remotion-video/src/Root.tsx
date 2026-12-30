import { Composition, Folder } from "remotion";
import { QuazLinkPromo } from "./QuazLinkPromo/QuazLinkPromo";
import { Scene1Hook } from "./QuazLinkPromo/scenes/Scene1Hook";
import { Scene2Hero } from "./QuazLinkPromo/scenes/Scene2Hero";
import { Scene3SpeedPOS } from "./QuazLinkPromo/scenes/Scene3SpeedPOS";
import { Scene4InventorySecurity } from "./QuazLinkPromo/scenes/Scene4InventorySecurity";
import { Scene5SmartEcosystem } from "./QuazLinkPromo/scenes/Scene5SmartEcosystem";
import { Scene6ClimaxCTA } from "./QuazLinkPromo/scenes/Scene6ClimaxCTA";
import { AnniversaryVideo } from "./AnniversaryEdit/AnniversaryVideo";
import { ProductAd10s } from "./ProductAd10s/ProductAd10s";
import { HelloWorld } from "./HelloWorld";

export const RemotionRoot: React.FC = () => {
  return (
    <>
      {/* 🎬 10-Second Vertical Product Ad Demo (9:16 Reel/Story, 1080x1920, 300 frames) */}
      <Composition
        id="ProductAd10s"
        component={ProductAd10s}
        durationInFrames={300}
        fps={30}
        width={1080}
        height={1920}
      />
      {/* 💍 1st Engagement Anniversary Cinematic Video (9:16 Vertical Reel, 1080x1920, 28s with Black Screen Outro) */}
      <Composition
        id="AnniversaryVideo"
        component={AnniversaryVideo}
        durationInFrames={840}
        fps={30}
        width={1080}
        height={1920}
      />

      {/* 🚀 Master Promotional Ad Video (30 Seconds Full HD 1080p) */}
      <Composition
        id="QuazLinkPromo"
        component={QuazLinkPromo}
        durationInFrames={900}
        fps={30}
        width={1920}
        height={1080}
        defaultProps={{
          primaryColor: "#06b6d4",
        }}
      />

      {/* Individual Scene Previews for Studio Tuning */}
      <Folder name="QuazLinkPromo-Scenes">
        <Composition
          id="Scene1-Hook"
          component={Scene1Hook}
          durationInFrames={120}
          fps={30}
          width={1920}
          height={1080}
        />
        <Composition
          id="Scene2-Hero"
          component={Scene2Hero}
          durationInFrames={150}
          fps={30}
          width={1920}
          height={1080}
        />
        <Composition
          id="Scene3-SpeedPOS"
          component={Scene3SpeedPOS}
          durationInFrames={150}
          fps={30}
          width={1920}
          height={1080}
        />
        <Composition
          id="Scene4-InventorySecurity"
          component={Scene4InventorySecurity}
          durationInFrames={150}
          fps={30}
          width={1920}
          height={1080}
        />
        <Composition
          id="Scene5-SmartEcosystem"
          component={Scene5SmartEcosystem}
          durationInFrames={150}
          fps={30}
          width={1920}
          height={1080}
        />
        <Composition
          id="Scene6-ClimaxCTA"
          component={Scene6ClimaxCTA}
          durationInFrames={180}
          fps={30}
          width={1920}
          height={1080}
        />
      </Folder>

      {/* Default Template Elements */}
      <Folder name="Legacy">
        <Composition
          id="HelloWorld"
          component={HelloWorld}
          durationInFrames={150}
          fps={30}
          width={1920}
          height={1080}
          defaultProps={{
            titleText: "QuazLink Platform",
            titleColor: "#000000",
            logoColor1: "#06b6d4",
            logoColor2: "#10b981",
          }}
        />
      </Folder>
    </>
  );
};
