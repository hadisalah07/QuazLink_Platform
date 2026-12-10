import React from "react";
import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { Award, CheckCircle2, ChevronLeft, Gift, Headset, PhoneCall, ShieldCheck, Sparkles, Star } from "lucide-react";
import { CAIRO_FONT, COLORS } from "../constants";
import { Badge } from "../components/Badge";

export const Scene6ClimaxCTA: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const entrance = spring({
    frame,
    fps,
    config: { damping: 12, stiffness: 90 },
  });

  const buttonPulse = interpolate(
    Math.sin(frame * 0.1),
    [-1, 1],
    [1, 1.05]
  );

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
        textAlign: "center",
      }}
    >
      {/* Golden Highlight Badge */}
      <div
        style={{
          transform: `scale(${entrance})`,
          opacity: entrance,
          marginBottom: 24,
        }}
      >
        <div
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 12,
            padding: "12px 32px",
            borderRadius: 9999,
            background: "linear-gradient(135deg, rgba(245, 158, 11, 0.25), rgba(217, 119, 6, 0.15))",
            border: "2px solid #f59e0b",
            boxShadow: `0 0 35px ${COLORS.amberGlow}`,
            color: "#fbbf24",
            fontSize: 24,
            fontWeight: 900,
          }}
        >
          <Award size={26} color="#fbbf24" />
          <span>ترخيص دائم مدى الحياة (Lifetime License) • بدون اشتراكات إجبارية!</span>
        </div>
      </div>

      {/* Main Closing Title */}
      <h1
        style={{
          fontSize: 62,
          fontWeight: 900,
          color: COLORS.textMain,
          margin: "0 0 20px 0",
          maxWidth: 1100,
          lineHeight: 1.25,
          transform: `scale(${entrance})`,
          opacity: entrance,
        }}
      >
        طوّر إدارة محلك وانتقل إلى{" "}
        <span
          style={{
            background: `linear-gradient(135deg, ${COLORS.cyan}, ${COLORS.emerald})`,
            WebkitBackgroundClip: "text",
            WebkitTextFillColor: "transparent",
            textShadow: `0 0 45px ${COLORS.cyanGlow}`,
          }}
        >
          QuazLink Enterprise
        </span>
      </h1>

      <p
        style={{
          fontSize: 24,
          color: COLORS.textMuted,
          margin: "0 0 40px 0",
          maxWidth: 950,
          fontWeight: 600,
        }}
      >
        أسرع كاشير، أدق حوكمة للمخازن والورديات، وفواتير واتساب ذكية — كل ذلك في شاشة واحدة
      </p>

      {/* Trust Badges */}
      <div
        style={{
          display: "flex",
          gap: 28,
          marginBottom: 44,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            color: COLORS.emerald,
            fontSize: 18,
            fontWeight: 800,
            background: "rgba(16, 185, 129, 0.1)",
            padding: "8px 20px",
            borderRadius: 30,
            border: `1px solid ${COLORS.emerald}40`,
          }}
        >
          <CheckCircle2 size={20} />
          <span>تركيب وتدريب فوري</span>
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            color: COLORS.cyan,
            fontSize: 18,
            fontWeight: 800,
            background: "rgba(6, 182, 212, 0.1)",
            padding: "8px 20px",
            borderRadius: 30,
            border: `1px solid ${COLORS.cyan}40`,
          }}
        >
          <Headset size={20} />
          <span>دعم فني وتحديثات مستمرة</span>
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            color: COLORS.amber,
            fontSize: 18,
            fontWeight: 800,
            background: "rgba(245, 158, 11, 0.1)",
            padding: "8px 20px",
            borderRadius: 30,
            border: `1px solid ${COLORS.amber}40`,
          }}
        >
          <Gift size={20} />
          <span>نسخة تجريبية مجانية بالكامل</span>
        </div>
      </div>

      {/* Giant CTA Button */}
      <div
        style={{
          transform: `scale(${buttonPulse})`,
          cursor: "pointer",
        }}
      >
        <div
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 16,
            padding: "18px 48px",
            borderRadius: 20,
            background: `linear-gradient(135deg, ${COLORS.cyan}, ${COLORS.emerald})`,
            boxShadow: `0 15px 40px -5px ${COLORS.emeraldGlow}, 0 0 35px ${COLORS.cyanGlow}`,
            color: "#ffffff",
            fontSize: 28,
            fontWeight: 900,
            letterSpacing: "0.5px",
          }}
        >
          <PhoneCall size={30} />
          <span>تواصل معنا الآن واحصل على العرض الحصري!</span>
          <ChevronLeft size={30} />
        </div>
      </div>

      {/* Footer Branding */}
      <div
        style={{
          marginTop: 40,
          fontSize: 17,
          color: COLORS.textDim,
          fontWeight: 700,
          display: "flex",
          gap: 16,
        }}
      >
        <span>⚡ QuazLink Commercial Operating System</span>
        <span>•</span>
        <span>quazlink.com</span>
        <span>•</span>
        <span>صُمم خصيصاً لأقوى أداء ميداني</span>
      </div>
    </div>
  );
};
