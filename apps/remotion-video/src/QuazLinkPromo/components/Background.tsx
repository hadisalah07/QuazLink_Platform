import React, { useMemo } from "react";
import { interpolate, useCurrentFrame, useVideoConfig } from "remotion";

const NODE_COLORS = ["#22D3EE", "#818CF8", "#A78BFA", "#38BDF8", "#06B6D4"];
const NODE_COUNT = 54;
const MAX_CONNECT_DISTANCE = 175;

// Deterministic pseudo-random generator
function pseudoRandom(seed: number) {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

export const Background: React.FC = () => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();

  // Generate fixed base seed for particles once
  const baseParticles = useMemo(() => {
    return Array.from({ length: NODE_COUNT }, (_, i) => {
      const rx = pseudoRandom(i + 1);
      const ry = pseudoRandom(i + 101);
      const rSpeed = pseudoRandom(i + 201);
      const rAngle = pseudoRandom(i + 301) * Math.PI * 2;
      const speed = 0.35 + rSpeed * 0.35; // smooth drift speed

      return {
        id: i,
        x0: rx * width,
        y0: ry * height,
        vx: Math.cos(rAngle) * speed,
        vy: Math.sin(rAngle) * speed,
        radius: 1.8 + (i % 3 === 0 ? 1.5 : 0) + (i % 7 === 0 ? 1.8 : 0),
        color: NODE_COLORS[i % NODE_COLORS.length],
        isHub: i % 6 === 0,
        phaseOffset: pseudoRandom(i + 401) * Math.PI * 2,
      };
    });
  }, [width, height]);

  // Compute current frame positions for all particles
  const currentParticles = useMemo(() => {
    return baseParticles.map((p) => {
      // Linear drift over frames
      let rawX = p.x0 + p.vx * frame;
      let rawY = p.y0 + p.vy * frame;

      // Wrap around bounds with margin
      const margin = 20;
      const w = width + margin * 2;
      const h = height + margin * 2;

      rawX = ((rawX + margin) % w + w) % w - margin;
      rawY = ((rawY + margin) % h + h) % h - margin;

      // Organic subtle floating wave
      const waveX = Math.sin(frame * 0.02 + p.phaseOffset) * 6;
      const waveY = Math.cos(frame * 0.025 + p.phaseOffset) * 6;

      return {
        ...p,
        x: rawX + waveX,
        y: rawY + waveY,
      };
    });
  }, [baseParticles, frame, width, height]);

  // Compute constellation line segments
  const connections = useMemo(() => {
    const lines: Array<{
      id: string;
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      opacity: number;
      color: string;
    }> = [];

    const len = currentParticles.length;
    for (let i = 0; i < len; i++) {
      const p1 = currentParticles[i];
      for (let j = i + 1; j < len; j++) {
        const p2 = currentParticles[j];
        const dx = p1.x - p2.x;
        const dy = p1.y - p2.y;
        const distSq = dx * dx + dy * dy;

        if (distSq < MAX_CONNECT_DISTANCE * MAX_CONNECT_DISTANCE) {
          const dist = Math.sqrt(distSq);
          const factor = 1 - dist / MAX_CONNECT_DISTANCE;
          // Smooth alpha matching platform's StarField.tsx
          const opacity = factor * 0.38;
          lines.push({
            id: `${i}-${j}`,
            x1: p1.x,
            y1: p1.y,
            x2: p2.x,
            y2: p2.y,
            opacity,
            color: p1.isHub || p2.isHub ? "rgba(34, 211, 238, " : "rgba(139, 92, 246, ",
          });
        }
      }
    }
    return lines;
  }, [currentParticles]);

  // Nebula floating centers
  const nebula1X = interpolate(Math.sin(frame * 0.015), [-1, 1], [15, 22]);
  const nebula1Y = interpolate(Math.cos(frame * 0.012), [-1, 1], [15, 25]);

  const nebula2X = interpolate(Math.cos(frame * 0.014), [-1, 1], [80, 88]);
  const nebula2Y = interpolate(Math.sin(frame * 0.018), [-1, 1], [60, 70]);

  const nebula3X = interpolate(Math.sin(frame * 0.011), [-1, 1], [45, 55]);
  const nebula3Y = interpolate(Math.cos(frame * 0.016), [-1, 1], [85, 95]);

  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        backgroundColor: "#060913", // Platform exact obsidian navy background
        overflow: "hidden",
        zIndex: 0,
      }}
    >
      {/* 🌌 Platform Exact Nebula Radial Gradients (Pure GPU Accelerated, No Grid!) */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          backgroundImage: `
            radial-gradient(circle at ${nebula1X}% ${nebula1Y}%, rgba(34, 211, 238, 0.16) 0%, rgba(34, 211, 238, 0.04) 35%, transparent 65%),
            radial-gradient(circle at ${nebula2X}% ${nebula2Y}%, rgba(139, 92, 246, 0.18) 0%, rgba(139, 92, 246, 0.04) 40%, transparent 70%),
            radial-gradient(circle at ${nebula3X}% ${nebula3Y}%, rgba(16, 185, 129, 0.11) 0%, transparent 50%)
          `,
          pointerEvents: "none",
        }}
      />

      {/* 🌐 Dynamic Constellation Network (SVG Connected Nodes) */}
      <svg
        width={width}
        height={height}
        style={{
          position: "absolute",
          inset: 0,
          pointerEvents: "none",
        }}
      >
        <defs>
          <filter id="glow" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="3" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* Constellation Connection Lines */}
        {connections.map((line) => (
          <line
            key={line.id}
            x1={line.x1}
            y1={line.y1}
            x2={line.x2}
            y2={line.y2}
            stroke={`${line.color}${line.opacity})`}
            strokeWidth={0.9}
          />
        ))}

        {/* Dynamic Nodes / Particles */}
        {currentParticles.map((p) => (
          <g key={p.id}>
            {/* Halo for hub nodes */}
            {p.isHub && (
              <circle
                cx={p.x}
                cy={p.y}
                r={p.radius * 3.5}
                fill={p.color}
                opacity={0.18}
              />
            )}
            {/* Main particle dot */}
            <circle
              cx={p.x}
              cy={p.y}
              r={p.radius}
              fill={p.color}
              opacity={0.85}
              filter={p.isHub ? "url(#glow)" : undefined}
            />
          </g>
        ))}
      </svg>
    </div>
  );
};
