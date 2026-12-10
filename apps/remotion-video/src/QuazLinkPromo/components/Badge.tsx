import React from "react";
import { spring, useCurrentFrame, useVideoConfig } from "remotion";
import { CAIRO_FONT, COLORS } from "../constants";

interface BadgeProps {
  icon?: React.ReactNode;
  text: string;
  color?: string;
  glowColor?: string;
  delay?: number;
  fontSize?: number;
  style?: React.CSSProperties;
}

export const Badge: React.FC<BadgeProps> = ({
  icon,
  text,
  color = COLORS.cyan,
  glowColor = COLORS.cyanGlow,
  delay = 0,
  fontSize = 20,
  style,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const progress = spring({
    frame: frame - delay,
    fps,
    config: {
      damping: 12,
      stiffness: 100,
      mass: 0.8,
    },
  });

  const scale = Math.max(0, Math.min(1, progress));
  const opacity = Math.max(0, Math.min(1, progress * 1.5));

  return (
    <div
      dir="rtl"
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: "12px",
        padding: "10px 24px",
        borderRadius: "9999px",
        background: "rgba(15, 23, 42, 0.8)",
        backdropFilter: "blur(16px)",
        border: `1.5px solid ${color}80`,
        boxShadow: `0 0 25px ${glowColor}`,
        color: COLORS.textMain,
        fontFamily: CAIRO_FONT,
        fontSize,
        fontWeight: 700,
        transform: `scale(${scale})`,
        opacity,
        transformOrigin: "center center",
        ...style,
      }}
    >
      {icon && (
        <span
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            color,
          }}
        >
          {icon}
        </span>
      )}
      <span>{text}</span>
    </div>
  );
};
