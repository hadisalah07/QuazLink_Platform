import React from "react";
import { interpolate, useCurrentFrame } from "remotion";
import { SCENE_CUT_FRAMES } from "../constants";

export const LightLeak: React.FC = () => {
  const frame = useCurrentFrame();

  // Find if we are currently near any cut frame
  let peakOpacity = 0;
  let flareSide = 0; // -1 left, 1 right

  for (let i = 0; i < SCENE_CUT_FRAMES.length; i++) {
    const cut = SCENE_CUT_FRAMES[i];
    const diff = Math.abs(frame - cut);
    if (diff <= 8) {
      // 16-frame window around cut
      const progress = 1 - diff / 8;
      if (progress > peakOpacity) {
        peakOpacity = progress;
        flareSide = i % 2 === 0 ? -1 : 1;
      }
    }
  }

  if (peakOpacity <= 0.01) {
    return null;
  }

  // Smooth cinematic ease
  const opacity = interpolate(peakOpacity, [0, 1], [0, 0.75]);

  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        pointerEvents: "none",
        zIndex: 25,
        opacity,
        background: `
          radial-gradient(ellipse 90% 70% at ${flareSide === -1 ? "15% 30%" : "85% 70%"}, rgba(253, 230, 138, 0.9) 0%, rgba(245, 158, 11, 0.5) 40%, rgba(244, 114, 182, 0.2) 65%, transparent 85%)
        `,
        mixBlendMode: "screen",
        filter: "blur(20px)",
      }}
    />
  );
};
