import React from "react";
import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { CheckCircle2, FileText, Printer, ShieldAlert, Sparkles, WifiOff, Zap } from "lucide-react";
import { CAIRO_FONT, COLORS } from "../constants";
import { Badge } from "../components/Badge";

export const Scene3SpeedPOS: React.FC = () => {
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

  // Animated receipt printing motion
  const receiptHeight = interpolate(frame, [25, 75], [0, 420], {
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
        justifyContent: "center",
        padding: "0 80px",
        fontFamily: CAIRO_FONT,
        opacity: fadeOut,
      }}
    >
      <Badge
        icon={<Zap size={22} />}
        text="السرعة والاستقرار الميداني الفائق"
        color={COLORS.emerald}
        glowColor={COLORS.emeraldGlow}
        delay={0}
        fontSize={20}
        style={{ marginBottom: 24 }}
      />

      <h2
        style={{
          fontSize: 52,
          fontWeight: 900,
          textAlign: "center",
          color: COLORS.textMain,
          margin: "0 0 45px 0",
          transform: `scale(${entrance})`,
          opacity: entrance,
        }}
      >
        كاشير فائق السرعة •{" "}
        <span
          style={{
            color: COLORS.emerald,
            textShadow: `0 0 35px ${COLORS.emeraldGlow}`,
          }}
        >
          شغال أوفلاين 100%
        </span>
      </h2>

      {/* Grid: 2 Feature Cards + Live Receipt Simulation */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "1.4fr 1fr",
          gap: 36,
          width: "100%",
          maxWidth: 1300,
          alignItems: "center",
        }}
      >
        {/* Left Column: Feature Highlights */}
        <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
          {/* Card 1: 100% Offline First */}
          <div
            style={{
              padding: "28px 32px",
              borderRadius: 22,
              background: "rgba(15, 23, 42, 0.8)",
              backdropFilter: "blur(20px)",
              border: `1.5px solid ${COLORS.emerald}50`,
              boxShadow: `0 15px 35px rgba(0, 0, 0, 0.5), 0 0 25px ${COLORS.emeraldGlow}30`,
              display: "flex",
              gap: 22,
              alignItems: "flex-start",
            }}
          >
            <div
              style={{
                width: 64,
                height: 64,
                borderRadius: 18,
                background: "rgba(16, 185, 129, 0.15)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                border: `1.5px solid ${COLORS.emerald}60`,
                flexShrink: 0,
              }}
            >
              <WifiOff size={32} color={COLORS.emerald} />
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                <h3 style={{ fontSize: 26, fontWeight: 800, margin: 0, color: COLORS.textMain }}>
                  بيئة عمل محلية 100% (Offline-First)
                </h3>
                <span
                  style={{
                    background: "rgba(16, 185, 129, 0.2)",
                    color: COLORS.emerald,
                    padding: "3px 12px",
                    borderRadius: 20,
                    fontSize: 13,
                    fontWeight: 700,
                  }}
                >
                  صفر تعطل
                </span>
              </div>
              <p style={{ fontSize: 18, color: COLORS.textMuted, lineHeight: 1.6, margin: 0 }}>
                المحل يستمر في إصدار فواتير البيع والشراء والطباعة بكفاءة كاملة حتى في حال انقطاع الإنترنت، دون أي توقف أو تعطيل لحركة تجارتك.
              </p>
            </div>
          </div>

          {/* Card 2: Raster Print Engine */}
          <div
            style={{
              padding: "28px 32px",
              borderRadius: 22,
              background: "rgba(15, 23, 42, 0.8)",
              backdropFilter: "blur(20px)",
              border: `1.5px solid ${COLORS.cyan}50`,
              boxShadow: `0 15px 35px rgba(0, 0, 0, 0.5), 0 0 25px ${COLORS.cyanGlow}30`,
              display: "flex",
              gap: 22,
              alignItems: "flex-start",
            }}
          >
            <div
              style={{
                width: 64,
                height: 64,
                borderRadius: 18,
                background: "rgba(6, 182, 212, 0.15)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                border: `1.5px solid ${COLORS.cyan}60`,
                flexShrink: 0,
              }}
            >
              <Printer size={32} color={COLORS.cyan} />
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                <h3 style={{ fontSize: 26, fontWeight: 800, margin: 0, color: COLORS.textMain }}>
                  محرك طباعة حرارية نقي (1.8ms)
                </h3>
                <span
                  style={{
                    background: "rgba(6, 182, 212, 0.2)",
                    color: COLORS.cyan,
                    padding: "3px 12px",
                    borderRadius: 20,
                    fontSize: 13,
                    fontWeight: 700,
                  }}
                >
                  80mm & 57mm & A4
                </span>
              </div>
              <p style={{ fontSize: 18, color: COLORS.textMuted, lineHeight: 1.6, margin: 0 }}>
                طباعة كريستالية باللغة العربية فائقة الوضوح لكافة الطابعات الحرارية الصينية والعالمية بدون أي تشوه أو مشاكل في الخطوط.
              </p>
            </div>
          </div>
        </div>

        {/* Right Column: Live Animated Thermal Receipt Simulation */}
        <div
          style={{
            position: "relative",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
          }}
        >
          {/* Top Thermal Printer Slot */}
          <div
            style={{
              width: 360,
              height: 24,
              borderRadius: "12px 12px 4px 4px",
              background: "#1e293b",
              border: `2px solid ${COLORS.emerald}`,
              boxShadow: `0 0 20px ${COLORS.emeraldGlow}`,
              zIndex: 10,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <span style={{ width: 140, height: 4, borderRadius: 2, background: COLORS.emerald }} />
          </div>

          {/* Paper coming out */}
          <div
            style={{
              width: 330,
              height: receiptHeight,
              background: "#ffffff",
              color: "#0f172a",
              overflow: "hidden",
              boxShadow: "0 20px 40px rgba(0, 0, 0, 0.6)",
              padding: "16px 20px",
              display: "flex",
              flexDirection: "column",
              gap: 8,
              borderBottom: "4px dashed #94a3b8",
              fontFamily: "monospace",
              fontSize: 13,
            }}
          >
            <div style={{ textAlign: "center", fontWeight: "bold", fontSize: 16, fontFamily: CAIRO_FONT }}>
              *** فاتورة مبيعات معتمدة ***
            </div>
            <div style={{ textAlign: "center", color: "#64748b", fontSize: 12 }}>
              QuazLink Store • فرع التجمع
            </div>
            <div style={{ borderBottom: "1px dashed #cbd5e1", margin: "4px 0" }} />
            
            <div style={{ display: "flex", justifyContent: "space-between", fontWeight: "bold" }}>
              <span>الصنف</span>
              <span>السعر</span>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between" }}>
              <span>iPhone 15 Pro Max 256GB</span>
              <span>54,000</span>
            </div>
            <div style={{ fontSize: 10, color: "#64748b" }}>S/N: 356891048291045</div>
            
            <div style={{ display: "flex", justifyContent: "space-between" }}>
              <span>شاحن Apple أصلي 20W</span>
              <span>950</span>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between" }}>
              <span>جراب سيليكون أصلي</span>
              <span>450</span>
            </div>

            <div style={{ borderBottom: "1px dashed #cbd5e1", margin: "4px 0" }} />
            <div style={{ display: "flex", justifyContent: "space-between", fontWeight: "bold", fontSize: 16 }}>
              <span>الإجمالي:</span>
              <span style={{ color: "#059669" }}>55,000 ج.م</span>
            </div>
            <div style={{ textAlign: "center", marginTop: 8, color: "#059669", fontWeight: "bold" }}>
              ✔ تمت الطباعة في 1.8 مللي ثانية
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
