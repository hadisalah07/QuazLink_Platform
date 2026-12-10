import React from "react";
import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { Barcode, CheckCircle2, DollarSign, Lock, ShieldCheck, TrendingUp } from "lucide-react";
import { CAIRO_FONT, COLORS } from "../constants";
import { Badge } from "../components/Badge";

export const Scene4InventorySecurity: React.FC = () => {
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

  // Animated counters
  const stockCount = Math.round(
    interpolate(frame, [15, 60], [120, 485], {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
    })
  );

  const zReportDiff = interpolate(frame, [25, 70], [500, 0], {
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
        icon={<Lock size={22} />}
        text="الأمان والحوكمة والرقابة المالية"
        color={COLORS.indigo}
        glowColor={COLORS.indigoGlow}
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
        تتبع السيريالات (IMEI) •{" "}
        <span
          style={{
            color: COLORS.indigo,
            textShadow: `0 0 35px ${COLORS.indigoGlow}`,
          }}
        >
          وحوكمة الخزينة والورديات
        </span>
      </h2>

      {/* 2 Main Columns */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "1fr 1fr",
          gap: 36,
          width: "100%",
          maxWidth: 1300,
        }}
      >
        {/* Card 1: IMEI & Serial Tracking */}
        <div
          style={{
            padding: "36px",
            borderRadius: 24,
            background: "rgba(15, 23, 42, 0.8)",
            backdropFilter: "blur(20px)",
            border: `1.5px solid ${COLORS.indigo}50`,
            boxShadow: `0 20px 40px rgba(0, 0, 0, 0.5), 0 0 25px ${COLORS.indigoGlow}25`,
            display: "flex",
            flexDirection: "column",
            gap: 20,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
            <div
              style={{
                width: 64,
                height: 64,
                borderRadius: 18,
                background: "rgba(99, 102, 241, 0.15)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                border: `1.5px solid ${COLORS.indigo}60`,
              }}
            >
              <Barcode size={32} color={COLORS.indigo} />
            </div>

            <div>
              <h3 style={{ fontSize: 26, fontWeight: 800, margin: 0, color: COLORS.textMain }}>
                تتبع السيريالات والضمان (IMEI)
              </h3>
              <span style={{ fontSize: 16, color: COLORS.indigo, fontWeight: 700 }}>
                محلات الموبايل، الأجهزة، والكمبيوتر
              </span>
            </div>
          </div>

          <p style={{ fontSize: 18, color: COLORS.textMuted, lineHeight: 1.6, margin: 0 }}>
            تتبع دقيق لكل قطعة من لحظة استلامها من المورد حتى بيعها للعميل النهائي، مع تسجيل مدة وتاريخ الضمان لمنع التلاعب وحماية أرباحك.
          </p>

          {/* Visual Stock Metric */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              padding: "16px 20px",
              borderRadius: 14,
              background: "rgba(30, 41, 59, 0.5)",
              border: "1px solid rgba(255, 255, 255, 0.08)",
            }}
          >
            <span style={{ fontSize: 16, color: COLORS.textMuted }}>إجمالي قطع السيريال المسجلة:</span>
            <span style={{ fontSize: 28, fontWeight: 900, color: COLORS.indigo }}>
              {stockCount} قطعة نشطة
            </span>
          </div>
        </div>

        {/* Card 2: Shift Governance & Z-Report */}
        <div
          style={{
            padding: "36px",
            borderRadius: 24,
            background: "rgba(15, 23, 42, 0.8)",
            backdropFilter: "blur(20px)",
            border: `1.5px solid ${COLORS.amber}50`,
            boxShadow: `0 20px 40px rgba(0, 0, 0, 0.5), 0 0 25px ${COLORS.amberGlow}25`,
            display: "flex",
            flexDirection: "column",
            gap: 20,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
            <div
              style={{
                width: 64,
                height: 64,
                borderRadius: 18,
                background: "rgba(245, 158, 11, 0.15)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                border: `1.5px solid ${COLORS.amber}60`,
              }}
            >
              <ShieldCheck size={32} color={COLORS.amber} />
            </div>

            <div>
              <h3 style={{ fontSize: 26, fontWeight: 800, margin: 0, color: COLORS.textMain }}>
                حوكمة الخزينة وتقرير Z-Report
              </h3>
              <span style={{ fontSize: 16, color: COLORS.amber, fontWeight: 700 }}>
                تسليم وتسلم ورديات صارم
              </span>
            </div>
          </div>

          <p style={{ fontSize: 18, color: COLORS.textMuted, lineHeight: 1.6, margin: 0 }}>
            تسجيل فتح وإغلاق الوردية وجرد الكاش الفعلي في الدرج مع مقارنة آلية بالمبيعات وإصدار تقرير Z-Report شامل يمنع أي عجز أو سرقات.
          </p>

          {/* Visual Z-Report Metric */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              padding: "16px 20px",
              borderRadius: 14,
              background: "rgba(30, 41, 59, 0.5)",
              border: "1px solid rgba(255, 255, 255, 0.08)",
            }}
          >
            <span style={{ fontSize: 16, color: COLORS.textMuted }}>معدل عجز الخزينة والورديات:</span>
            <span style={{ fontSize: 28, fontWeight: 900, color: COLORS.emerald }}>
              {Math.round(zReportDiff)} ج.م (مطابقة 100%)
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
