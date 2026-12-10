import React from "react";
import { AbsoluteFill, Sequence } from "remotion";
import { Background } from "./components/Background";
import { Scene1Hook } from "./scenes/Scene1Hook";
import { Scene2Hero } from "./scenes/Scene2Hero";
import { Scene3SpeedPOS } from "./scenes/Scene3SpeedPOS";
import { Scene4InventorySecurity } from "./scenes/Scene4InventorySecurity";
import { Scene5SmartEcosystem } from "./scenes/Scene5SmartEcosystem";
import { Scene6ClimaxCTA } from "./scenes/Scene6ClimaxCTA";

export interface QuazLinkPromoProps {
  primaryColor?: string;
}

export const QuazLinkPromo: React.FC<QuazLinkPromoProps> = () => {
  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      {/* Persistent Animated Aurora & Cyber Background */}
      <Background />

      {/* Scene 1: The Problem & Dilemma (0 - 4s) */}
      <Sequence from={0} durationInFrames={120} name="Scene 1: Problem">
        <Scene1Hook />
      </Sequence>

      {/* Scene 2: Platform Reveal & Hero POS (4 - 9s) */}
      <Sequence from={120} durationInFrames={150} name="Scene 2: Platform Reveal">
        <Scene2Hero />
      </Sequence>

      {/* Scene 3: Lightning POS & 100% Offline-First (9 - 14s) */}
      <Sequence from={270} durationInFrames={150} name="Scene 3: Speed & Offline POS">
        <Scene3SpeedPOS />
      </Sequence>

      {/* Scene 4: IMEI / Serial Tracking & Shift Governance (14 - 19s) */}
      <Sequence from={420} durationInFrames={150} name="Scene 4: Inventory & Security">
        <Scene4InventorySecurity />
      </Sequence>

      {/* Scene 5: WhatsApp, Cloud Backup & AI Ecosystem (19 - 24s) */}
      <Sequence from={570} durationInFrames={150} name="Scene 5: Smart Ecosystem">
        <Scene5SmartEcosystem />
      </Sequence>

      {/* Scene 6: Climax & Lifetime License CTA (24 - 30s) */}
      <Sequence from={720} durationInFrames={180} name="Scene 6: Call To Action">
        <Scene6ClimaxCTA />
      </Sequence>
    </AbsoluteFill>
  );
};
