import React from "react";
import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import {
  FONT_ALEXANDRIA,
  FONT_CAIRO,
  FONT_CINZEL,
  FONT_GREAT_VIBES,
} from "../constants";

interface CaptionItem {
  start: number;
  end: number;
  badge?: string;
  arabicTitle: string;
  subtitle?: string;
  cursive?: string;
  position: "top" | "center";
}

const CAPTIONS: CaptionItem[] = [
  // 1. Opening Caption on First Photo
  {
    start: 0,
    end: 105,
    badge: "💍 1ST ENGAGEMENT ANNIVERSARY",
    arabicTitle: "ذكرى خطوبتنا الأولى",
    cursive: "One Year of Endless Love",
    subtitle: "أجمل سنة عدت في حياتنا سوا 💖",
    position: "top",
  },
  // 2. Final Outro Caption on Black Screen (Frames 715 to 840)
  {
    start: 715,
    end: 840,
    badge: "🤍 TO INFINITY & BEYOND",
    arabicTitle: "ضحكتك هي نور طريقي",
    cursive: "You and Me, Always",
    subtitle: "كل خطوة جاية هتكون أحلى وإحنا سوا",
    position: "center",
  },
];

export const CaptionOverlay: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        pointerEvents: "none",
        zIndex: 35,
      }}
    >
      {CAPTIONS.map((cap, idx) => {
        if (frame < cap.start || frame > cap.end) {
          return null;
        }

        const localFrame = frame - cap.start;
        const duration = cap.end - cap.start;

        // Spring entrance
        const entrance = spring({
          frame: localFrame,
          fps,
          config: { damping: 14, stiffness: 100 },
        });

        // Fade out at end of caption
        const fadeOut = interpolate(
          localFrame,
          [duration - 15, duration],
          [1, 0],
          { extrapolateLeft: "clamp", extrapolateRight: "clamp" }
        );

        const opacity = entrance * fadeOut;
        const translateY = interpolate(entrance, [0, 1], [30, 0]);

        const isCenter = cap.position === "center";

        return (
          <div
            key={idx}
            dir="rtl"
            style={{
              position: "absolute",
              left: 50,
              right: 50,
              top: isCenter ? "50%" : 120,
              display: "flex",
              justifyContent: "center",
              transform: isCenter
                ? `translateY(calc(-50% + ${translateY}px))`
                : `translateY(-${translateY}px)`,
              opacity,
            }}
          >
            {/* 💎 Luxury Dark Glassmorphic Card for 100% Contrast */}
            <div
              style={{
                width: "100%",
                maxWidth: 920,
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                textAlign: "center",
                padding: isCenter ? "38px 42px" : "26px 36px",
                borderRadius: 32,
                background: isCenter ? "rgba(10, 5, 22, 0.94)" : "rgba(10, 5, 20, 0.88)",
                backdropFilter: "blur(24px)",
                border: "2px solid rgba(245, 158, 11, 0.7)",
                boxShadow: `
                  0 25px 60px rgba(0, 0, 0, 0.98),
                  0 0 40px rgba(245, 158, 11, 0.45),
                  inset 0 0 25px rgba(245, 158, 11, 0.18)
                `,
              }}
            >
              {/* Golden Badge */}
              {cap.badge && (
                <div
                  dir="ltr"
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 8,
                    padding: "7px 26px",
                    borderRadius: 9999,
                    background: "linear-gradient(135deg, rgba(245, 158, 11, 0.35), rgba(217, 119, 6, 0.25))",
                    border: "1.5px solid #F59E0B",
                    boxShadow: "0 0 20px rgba(245, 158, 11, 0.5)",
                    color: "#FDE68A",
                    fontFamily: FONT_CINZEL,
                    fontSize: isCenter ? 18 : 17,
                    fontWeight: 900,
                    letterSpacing: "2px",
                    marginBottom: 12,
                    textShadow: "0 2px 4px rgba(0, 0, 0, 0.9)",
                  }}
                >
                  <span>{cap.badge}</span>
                </div>
              )}

              {/* Main Arabic Title */}
              <h2
                style={{
                  fontFamily: FONT_ALEXANDRIA,
                  fontSize: isCenter ? 52 : 48,
                  fontWeight: 900,
                  color: "#FFFFFF",
                  margin: "6px 0",
                  lineHeight: 1.3,
                  textShadow: `
                    0 3px 8px rgba(0, 0, 0, 1),
                    0 0 28px rgba(245, 158, 11, 0.95),
                    0 0 50px rgba(217, 119, 6, 0.6)
                  `,
                  letterSpacing: "-0.5px",
                }}
              >
                {cap.arabicTitle}
              </h2>

              {/* English Cursive Accent */}
              {cap.cursive && (
                <span
                  dir="ltr"
                  style={{
                    fontFamily: FONT_GREAT_VIBES,
                    fontSize: isCenter ? 44 : 40,
                    color: "#FDE68A",
                    textShadow: "0 2px 10px rgba(0, 0, 0, 1), 0 0 22px rgba(245, 158, 11, 0.75)",
                    margin: "4px 0 10px 0",
                  }}
                >
                  {cap.cursive}
                </span>
              )}

              {/* Arabic Subtitle */}
              {cap.subtitle && (
                <div
                  style={{
                    padding: "10px 28px",
                    borderRadius: 16,
                    background: "rgba(255, 255, 255, 0.08)",
                    border: "1px solid rgba(255, 255, 255, 0.15)",
                    marginTop: 6,
                  }}
                >
                  <p
                    style={{
                      fontFamily: FONT_CAIRO,
                      fontSize: isCenter ? 26 : 24,
                      fontWeight: 800,
                      color: "#FFFBEB",
                      margin: 0,
                      textShadow: "0 2px 8px rgba(0, 0, 0, 1)",
                    }}
                  >
                    {cap.subtitle}
                  </p>
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
};
