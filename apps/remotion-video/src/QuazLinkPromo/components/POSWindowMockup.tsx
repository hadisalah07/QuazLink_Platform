import React from "react";
import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import {
  Barcode,
  Printer,
  QrCode,
  ShieldCheck,
  Smartphone,
  WifiOff,
  Zap,
} from "lucide-react";
import { CAIRO_FONT, COLORS } from "../constants";

interface POSWindowProps {
  delay?: number;
  highlightAction?: "scan" | "print" | "whatsapp" | "offline";
  style?: React.CSSProperties;
}

export const POSWindowMockup: React.FC<POSWindowProps> = ({
  delay = 0,
  highlightAction,
  style,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const entrance = spring({
    frame: frame - delay,
    fps,
    config: {
      damping: 14,
      stiffness: 90,
      mass: 0.9,
    },
  });

  const translateY = interpolate(entrance, [0, 1], [80, 0]);
  const rotateX = interpolate(entrance, [0, 1], [15, 0]);
  const opacity = interpolate(entrance, [0, 0.4, 1], [0, 0.7, 1]);

  // Subtle 3D floating animation after entrance
  const floatY = Math.sin((frame - delay) * 0.04) * 6;
  const floatRotX = Math.cos((frame - delay) * 0.03) * 1.5;

  // Scan effect animation
  const scanProgress = interpolate(
    Math.sin((frame - delay) * 0.08),
    [-1, 1],
    [5, 95]
  );

  return (
    <div
      dir="rtl"
      style={{
        width: 1100,
        borderRadius: 24,
        background: "rgba(15, 23, 42, 0.88)",
        backdropFilter: "blur(24px)",
        border: `1.5px solid ${COLORS.borderGlass}`,
        boxShadow: `0 25px 60px -15px rgba(0, 0, 0, 0.7), 0 0 35px ${COLORS.cyanGlow}`,
        overflow: "hidden",
        fontFamily: CAIRO_FONT,
        color: COLORS.textMain,
        transform: `perspective(1200px) translateY(${translateY + floatY}px) rotateX(${rotateX + floatRotX}deg)`,
        opacity,
        ...style,
      }}
    >
      {/* Window Header */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "16px 28px",
          background: "rgba(30, 41, 59, 0.6)",
          borderBottom: "1px solid rgba(255, 255, 255, 0.08)",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          {/* Traffic light dots */}
          <div style={{ display: "flex", gap: 8 }}>
            <span style={{ width: 12, height: 12, borderRadius: "50%", background: "#ef4444" }} />
            <span style={{ width: 12, height: 12, borderRadius: "50%", background: "#f59e0b" }} />
            <span style={{ width: 12, height: 12, borderRadius: "50%", background: "#10b981" }} />
          </div>
          <span style={{ fontWeight: 800, fontSize: 18, color: COLORS.cyan, marginRight: 10 }}>
            QuazLink Enterprise POS
          </span>
          <span
            style={{
              fontSize: 13,
              padding: "4px 12px",
              borderRadius: 20,
              background: "rgba(16, 185, 129, 0.15)",
              color: COLORS.emerald,
              border: `1px solid ${COLORS.emerald}50`,
              display: "flex",
              alignItems: "center",
              gap: 6,
            }}
          >
            <span style={{ width: 6, height: 6, borderRadius: "50%", background: COLORS.emerald }} />
            متصل محلياً • شغال بدون إنترنت (100% Offline)
          </span>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <span style={{ fontSize: 14, color: COLORS.textMuted }}>الوردية: #42 (الخزينة الرئيسية)</span>
          <span
            style={{
              padding: "5px 14px",
              borderRadius: 8,
              background: "rgba(6, 182, 212, 0.15)",
              color: COLORS.cyan,
              fontSize: 13,
              fontWeight: 700,
            }}
          >
            v1.3.7 Enterprise
          </span>
        </div>
      </div>

      {/* POS Main Content Grid */}
      <div style={{ display: "grid", gridTemplateColumns: "1.7fr 1fr", gap: 24, padding: 24 }}>
        {/* Left: Invoice items & scanning */}
        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          {/* Search / Barcode Scan Bar */}
          <div
            style={{
              position: "relative",
              display: "flex",
              alignItems: "center",
              gap: 12,
              padding: "14px 20px",
              borderRadius: 14,
              background: "rgba(30, 41, 59, 0.8)",
              border: `1.5px solid ${highlightAction === "scan" ? COLORS.cyan : "rgba(255, 255, 255, 0.1)"}`,
              boxShadow: highlightAction === "scan" ? `0 0 20px ${COLORS.cyanGlow}` : "none",
            }}
          >
            <Barcode size={24} color={COLORS.cyan} />
            <span style={{ fontSize: 16, color: COLORS.textMain, fontWeight: 600 }}>
              مسح باركود الصنف أو إدخال السيريال (IMEI)...
            </span>
            <div
              style={{
                marginRight: "auto",
                display: "flex",
                alignItems: "center",
                gap: 6,
                background: "rgba(6, 182, 212, 0.2)",
                padding: "4px 10px",
                borderRadius: 6,
                fontSize: 12,
                color: COLORS.cyan,
              }}
            >
              <Zap size={14} />
              استجابة 0.05 ثانية
            </div>

            {/* Simulated laser scan line */}
            {highlightAction === "scan" && (
              <div
                style={{
                  position: "absolute",
                  left: `${scanProgress}%`,
                  top: 0,
                  bottom: 0,
                  width: 3,
                  background: COLORS.cyan,
                  boxShadow: `0 0 15px ${COLORS.cyan}`,
                }}
              />
            )}
          </div>

          {/* Table Rows */}
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: 10,
              background: "rgba(20, 27, 45, 0.6)",
              borderRadius: 16,
              padding: 14,
              border: "1px solid rgba(255, 255, 255, 0.05)",
            }}
          >
            {/* Row 1 */}
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                padding: "14px 18px",
                borderRadius: 12,
                background: "rgba(30, 41, 59, 0.7)",
                border: "1px solid rgba(255, 255, 255, 0.06)",
              }}
            >
              <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                <span style={{ fontWeight: 700, fontSize: 16 }}>Apple iPhone 15 Pro Max - 256GB</span>
                <span style={{ fontSize: 13, color: COLORS.emerald, display: "flex", alignItems: "center", gap: 6 }}>
                  <ShieldCheck size={14} />
                  IMEI: 356891048291045 • ضمان معتمد 12 شهر
                </span>
              </div>
              <div style={{ textAlign: "left" }}>
                <div style={{ fontWeight: 800, fontSize: 18, color: COLORS.cyan }}>54,000 ج.م</div>
                <span style={{ fontSize: 12, color: COLORS.textMuted }}>الكمية: 1</span>
              </div>
            </div>

            {/* Row 2 */}
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                padding: "14px 18px",
                borderRadius: 12,
                background: "rgba(30, 41, 59, 0.4)",
                border: "1px solid rgba(255, 255, 255, 0.04)",
              }}
            >
              <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                <span style={{ fontWeight: 700, fontSize: 16 }}>شاحن Apple سريع أصلـي 20W Type-C</span>
                <span style={{ fontSize: 13, color: COLORS.textMuted }}>سيريال المورد: SN-884920</span>
              </div>
              <div style={{ textAlign: "left" }}>
                <div style={{ fontWeight: 800, fontSize: 18, color: COLORS.textMain }}>950 ج.م</div>
                <span style={{ fontSize: 12, color: COLORS.textMuted }}>الكمية: 1</span>
              </div>
            </div>

            {/* Row 3 */}
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                padding: "14px 18px",
                borderRadius: 12,
                background: "rgba(30, 41, 59, 0.4)",
                border: "1px solid rgba(255, 255, 255, 0.04)",
              }}
            >
              <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                <span style={{ fontWeight: 700, fontSize: 16 }}>جراب حماية سيليكون أصلي ماج سيف MagSafe</span>
                <span style={{ fontSize: 13, color: COLORS.textMuted }}>اللون: أزرق تيتانيوم</span>
              </div>
              <div style={{ textAlign: "left" }}>
                <div style={{ fontWeight: 800, fontSize: 18, color: COLORS.textMain }}>450 ج.م</div>
                <span style={{ fontSize: 12, color: COLORS.textMuted }}>الكمية: 1</span>
              </div>
            </div>
          </div>
        </div>

        {/* Right: Checkout summary & instant actions */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            background: "rgba(20, 27, 45, 0.7)",
            borderRadius: 18,
            padding: 22,
            border: `1.5px solid ${COLORS.cyan}40`,
            boxShadow: `0 10px 30px rgba(0, 0, 0, 0.4)`,
          }}
        >
          {/* Totals */}
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <span style={{ fontSize: 15, fontWeight: 700, color: COLORS.textMuted }}>
              ملخص الفاتورة
            </span>

            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 15 }}>
              <span style={{ color: COLORS.textMuted }}>إجمالي الأصناف:</span>
              <span>55,400 ج.م</span>
            </div>

            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 15 }}>
              <span style={{ color: COLORS.emerald }}>خصم العرض الخاص:</span>
              <span style={{ color: COLORS.emerald, fontWeight: 700 }}>- 400 ج.م</span>
            </div>

            <div
              style={{
                height: 1,
                background: "rgba(255, 255, 255, 0.1)",
                margin: "4px 0",
              }}
            />

            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
              <span style={{ fontSize: 18, fontWeight: 800 }}>الصافي النهائي:</span>
              <span
                style={{
                  fontSize: 32,
                  fontWeight: 900,
                  color: COLORS.emerald,
                  textShadow: `0 0 20px ${COLORS.emeraldGlow}`,
                }}
              >
                55,000 ج.م
              </span>
            </div>
          </div>

          {/* Action Buttons */}
          <div style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 18 }}>
            {/* Instant Print Button */}
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 10,
                padding: "14px 18px",
                borderRadius: 12,
                background: highlightAction === "print"
                  ? `linear-gradient(135deg, ${COLORS.emerald}, ${COLORS.cyan})`
                  : "rgba(16, 185, 129, 0.2)",
                border: `1.5px solid ${COLORS.emerald}`,
                color: "#ffffff",
                fontWeight: 800,
                fontSize: 16,
                boxShadow: highlightAction === "print" ? `0 0 25px ${COLORS.emeraldGlow}` : "none",
              }}
            >
              <Printer size={20} />
              <span>طباعة حرارية فورية (1.8ms)</span>
            </div>

            {/* WhatsApp Receipt Button */}
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 10,
                padding: "14px 18px",
                borderRadius: 12,
                background: highlightAction === "whatsapp"
                  ? `linear-gradient(135deg, #25D366, #128C7E)`
                  : "rgba(37, 211, 102, 0.15)",
                border: "1.5px solid #25D366",
                color: "#ffffff",
                fontWeight: 800,
                fontSize: 16,
                boxShadow: highlightAction === "whatsapp" ? "0 0 25px rgba(37, 211, 102, 0.4)" : "none",
              }}
            >
              <Smartphone size={20} />
              <span>إرسال فاتورة رقمية على واتساب</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
