import React from "react";
import {
  AbsoluteFill,
  Audio,
  OffthreadVideo,
  interpolate,
  staticFile,
  useCurrentFrame,
} from "remotion";
import { GoldenDust } from "./components/GoldenDust";
import { LightLeak } from "./components/LightLeak";
import { CaptionOverlay } from "./components/CaptionOverlay";
import { ANNIVERSARY_COLORS } from "./constants";

export const AnniversaryVideo: React.FC = () => {
  const frame = useCurrentFrame();

  // Subtle breathing / slow zoom effect
  const mainScale = 1 + Math.sin(frame * 0.02) * 0.012;

  // Smooth fade to black screen at the end of the original video (frame 698 to 715)
  const videoOpacity = interpolate(frame, [698, 715], [1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  return (
    <AbsoluteFill style={{ backgroundColor: "#06020A", overflow: "hidden" }}>
      {/* 🎵 Original Audio with Smooth Outro Fade */}
      <Audio src={staticFile("anniversary_audio_extended.aac")} />

      {/* 🎬 Video Layers (Ambient Backdrop + Foreground Frame) */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          opacity: videoOpacity,
          pointerEvents: "none",
        }}
      >
        {/* 1. Ambient Blurred Video Background */}
        <div
          style={{
            position: "absolute",
            inset: -60,
            overflow: "hidden",
            zIndex: 1,
          }}
        >
          <OffthreadVideo
            src={staticFile("anniversary_source.mp4")}
            muted
            style={{
              width: "115%",
              height: "115%",
              objectFit: "cover",
              filter: "blur(45px) brightness(0.35) saturate(1.6)",
              transform: "scale(1.1)",
            }}
          />
        </div>

        {/* 2. Soft Dark Vignette & Atmosphere Gradient */}
        <div
          style={{
            position: "absolute",
            inset: 0,
            background: `
              radial-gradient(ellipse 95% 85% at 50% 50%, transparent 40%, rgba(6, 2, 10, 0.75) 100%),
              linear-gradient(to bottom, rgba(6, 2, 10, 0.6) 0%, transparent 20%, transparent 80%, rgba(6, 2, 10, 0.75) 100%)
            `,
            zIndex: 5,
          }}
        />

        {/* 3. Center Sharp Main Video Frame */}
        <div
          style={{
            position: "absolute",
            inset: 0,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 10,
          }}
        >
          <div
            style={{
              width: 980,
              height: 1740,
              borderRadius: 36,
              overflow: "hidden",
              border: `2.5px solid ${ANNIVERSARY_COLORS.borderGold}`,
              boxShadow: `
                0 25px 70px -10px rgba(0, 0, 0, 0.9),
                0 0 40px ${ANNIVERSARY_COLORS.glowGold},
                inset 0 0 20px rgba(245, 158, 11, 0.15)
              `,
              transform: `scale(${mainScale})`,
              position: "relative",
            }}
          >
            {/* Main Sharp Video (Video only, muted because master audio is handled above) */}
            <OffthreadVideo
              src={staticFile("anniversary_source.mp4")}
              muted
              style={{
                width: "100%",
                height: "100%",
                objectFit: "cover",
              }}
            />

            {/* Inner Golden Rim Reflection */}
            <div
              style={{
                position: "absolute",
                inset: 0,
                borderRadius: 36,
                border: "1px solid rgba(255, 255, 255, 0.2)",
              }}
            />
          </div>
        </div>

        {/* 3.5 Top and Bottom Contrast Scrim */}
        <div
          style={{
            position: "absolute",
            inset: 0,
            background: `
              linear-gradient(to bottom, rgba(6, 2, 10, 0.65) 0%, rgba(6, 2, 10, 0.2) 16%, transparent 32%, transparent 68%, rgba(6, 2, 10, 0.25) 82%, rgba(6, 2, 10, 0.75) 100%)
            `,
            zIndex: 20,
          }}
        />

        {/* 4. Smooth Golden Light Leak Flashes at Scene Cuts */}
        <LightLeak />

        {/* 5. Subtle Cinema Golden Border Frame */}
        <div
          style={{
            position: "absolute",
            inset: 18,
            borderRadius: 24,
            border: "1.5px solid rgba(245, 158, 11, 0.35)",
            zIndex: 25,
          }}
        />
      </div>

      {/* 🌌 Atmospheric Floating Golden Dust (Floats during video & on the black screen!) */}
      <GoldenDust />

      {/* 📝 Captions: First Photo Opening + Outro on Black Screen */}
      <CaptionOverlay />
    </AbsoluteFill>
  );
};
