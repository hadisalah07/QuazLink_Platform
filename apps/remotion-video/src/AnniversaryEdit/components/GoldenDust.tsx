import React, { useMemo } from "react";
import { useCurrentFrame, useVideoConfig } from "remotion";
import { ANNIVERSARY_COLORS } from "../constants";

const DUST_COUNT = 45;

function pseudoRandom(seed: number) {
  const x = Math.sin(seed * 91.345 + 54.123) * 32415.6543;
  return x - Math.floor(x);
}

export const GoldenDust: React.FC = () => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();

  const particles = useMemo(() => {
    return Array.from({ length: DUST_COUNT }, (_, i) => {
      const rx = pseudoRandom(i + 1);
      const ry = pseudoRandom(i + 50);
      const rSize = pseudoRandom(i + 100);
      const rSpeed = pseudoRandom(i + 150);
      const rWobble = pseudoRandom(i + 200);

      return {
        id: i,
        x0: rx * width,
        y0: ry * height,
        size: 2 + rSize * 5,
        speed: 0.8 + rSpeed * 1.2,
        wobbleSpeed: 0.02 + rWobble * 0.03,
        wobbleAmp: 10 + rWobble * 25,
        color: i % 3 === 0 ? ANNIVERSARY_COLORS.goldLight : i % 3 === 1 ? ANNIVERSARY_COLORS.roseGold : "#FFFFFF",
        isBokeh: i % 4 === 0,
      };
    });
  }, [width, height]);

  return (
    <svg
      width={width}
      height={height}
      style={{
        position: "absolute",
        inset: 0,
        pointerEvents: "none",
        zIndex: 15,
      }}
    >
      <defs>
        <filter id="dustGlow" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="3.5" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
        <filter id="bokehBlur" x="-100%" y="-100%" width="300%" height="300%">
          <feGaussianBlur stdDeviation="8" />
        </filter>
      </defs>

      {particles.map((p) => {
        // Particles drift gently upward
        const rawY = p.y0 - p.speed * frame;
        const y = ((rawY % height) + height) % height;
        const x = p.x0 + Math.sin(frame * p.wobbleSpeed + p.id) * p.wobbleAmp;

        const pulse = 0.5 + Math.sin(frame * 0.05 + p.id) * 0.45;

        if (p.isBokeh) {
          return (
            <circle
              key={p.id}
              cx={x}
              cy={y}
              r={p.size * 3}
              fill={p.color}
              opacity={pulse * 0.18}
              filter="url(#bokehBlur)"
            />
          );
        }

        return (
          <circle
            key={p.id}
            cx={x}
            cy={y}
            r={p.size}
            fill={p.color}
            opacity={pulse * 0.85}
            filter="url(#dustGlow)"
          />
        );
      })}
    </svg>
  );
};
