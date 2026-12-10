import React from "react";
import { Img, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { CheckCircle2, ShieldCheck, Zap } from "lucide-react";
import { CAIRO_FONT, COLORS } from "../constants";
import { POSWindowMockup } from "../components/POSWindowMockup";

export const Scene2Hero: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const entrance = spring({
    frame,
    fps,
    config: { damping: 13, stiffness: 90 },
  });

  const fadeOut = interpolate(frame, [130, 150], [1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  return (
    <div
      dir="rtl"
      style={{
        position: "absolute",
        inset: 0,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "flex-start",
        paddingTop: 45,
        fontFamily: CAIRO_FONT,
        opacity: fadeOut,
      }}
    >
      {/* Brand Hero Header */}
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: 12,
          textAlign: "center",
          marginBottom: 25,
          transform: `scale(${entrance})`,
          opacity: entrance,
        }}
      >
        {/* Glowing Official Platform Logo */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "center" }}>
          <Img
            src={staticFile("logo.png")}
            style={{
              width: 76,
              height: 76,
              filter: "drop-shadow(0 0 30px rgba(6, 182, 212, 0.8)) drop-shadow(0 0 10px rgba(139, 92, 246, 0.5))",
              objectFit: "contain",
            }}
          />
        </div>

        {/* Platform Version Pill (Matching Landing Page) */}
        <div
          dir="ltr"
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 10,
            padding: "6px 18px",
            borderRadius: 30,
            background: "rgba(15, 23, 42, 0.85)",
            border: "1px solid rgba(255, 255, 255, 0.15)",
            boxShadow: "0 0 25px rgba(6, 182, 212, 0.25)",
            fontSize: 14,
            fontWeight: 700,
          }}
        >
          <span style={{ width: 8, height: 8, borderRadius: "50%", background: "#22D3EE", boxShadow: "0 0 10px #22D3EE" }} />
          <span style={{ color: "#f8fafc" }}>Next-Gen Workflow & Retail Automation</span>
          <span
            style={{
              background: "rgba(34, 211, 238, 0.15)",
              color: "#22D3EE",
              padding: "2px 8px",
              borderRadius: 12,
              fontSize: 12,
              fontWeight: 800,
              border: "1px solid rgba(34, 211, 238, 0.3)",
            }}
          >
            v26.10.27
          </span>
        </div>

        {/* Title */}
        <h1
          style={{
            fontSize: 60,
            fontWeight: 900,
            margin: "4px 0 0 0",
            letterSpacing: "-0.5px",
            background: `linear-gradient(135deg, #ffffff 0%, ${COLORS.cyan} 50%, ${COLORS.emerald} 100%)`,
            WebkitBackgroundClip: "text",
            WebkitTextFillColor: "transparent",
            textShadow: `0 0 50px ${COLORS.cyanGlow}`,
          }}
        >
          QuazLink POS & ERP
        </h1>

        <p
          style={{
            fontSize: 22,
            fontWeight: 700,
            color: COLORS.textMuted,
            margin: 0,
            maxWidth: 900,
          }}
        >
          نظام تشغيل تجاري متكامل يُلبي الاحتياجات الميدانية اليومية لأصحاب المحلات والشركات
        </p>

        {/* 3 Value Pillars Mini Badges */}
        <div style={{ display: "flex", gap: 16, marginTop: 2 }}>
          <span
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              fontSize: 15,
              fontWeight: 700,
              color: COLORS.emerald,
              background: "rgba(16, 185, 129, 0.12)",
              padding: "5px 16px",
              borderRadius: 30,
              border: `1px solid ${COLORS.emerald}40`,
            }}
          >
            <CheckCircle2 size={16} />
            شغال أوفلاين 100% بدون نت
          </span>

          <span
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              fontSize: 15,
              fontWeight: 700,
              color: COLORS.cyan,
              background: "rgba(6, 182, 212, 0.12)",
              padding: "5px 16px",
              borderRadius: 30,
              border: `1px solid ${COLORS.cyan}40`,
            }}
          >
            <Zap size={16} />
            كاشير فوري وطباعة نقية 1.8ms
          </span>

          <span
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              fontSize: 15,
              fontWeight: 700,
              color: COLORS.amber,
              background: "rgba(245, 158, 11, 0.12)",
              padding: "5px 16px",
              borderRadius: 30,
              border: `1px solid ${COLORS.amber}40`,
            }}
          >
            <ShieldCheck size={16} />
            ترخيص دائم مدى الحياة
          </span>
        </div>
      </div>

      {/* Floating 3D POS Window */}
      <POSWindowMockup delay={15} highlightAction="scan" />
    </div>
  );
};
