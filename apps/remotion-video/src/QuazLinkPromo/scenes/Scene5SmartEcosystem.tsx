import React from "react";
import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { Cloud, MessageSquare, Sparkles, Smartphone, BarChart3, Bot } from "lucide-react";
import { CAIRO_FONT, COLORS } from "../constants";
import { Badge } from "../components/Badge";

export const Scene5SmartEcosystem: React.FC = () => {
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

  const features = [
    {
      icon: <MessageSquare size={32} color="#25D366" />,
      tag: "توفير تكلفة الورق",
      title: "فواتير رقمية عبر واتساب",
      desc: "إرسال فاتورة إلكترونية أنيقة باسم متجرك فورياً لهاتف العميل بمجرد تأكيد البيع.",
      border: "#25D366",
      glow: "rgba(37, 211, 102, 0.3)",
      delay: 5,
    },
    {
      icon: <Cloud size={32} color="#4285F4" />,
      tag: "حماية 100% لبياناتك",
      title: "نسخ سحابي على Google Drive",
      desc: "رفع نسخ احتياطية مشفرة وتلقائية لسحابتك الخاصة لحماية تجارتك من أي عطل.",
      border: "#4285F4",
      glow: "rgba(66, 133, 244, 0.3)",
      delay: 15,
    },
    {
      icon: <Bot size={32} color={COLORS.cyan} />,
      tag: "مضاعفة المبيعات",
      title: "محرك التسويق بالذكاء الاصطناعي",
      desc: "صياغة بوستات وعروض دعائية احترافية لمنتجاتك تلقائياً لنشرها على السوشيال ميديا.",
      border: COLORS.cyan,
      glow: COLORS.cyanGlow,
      delay: 25,
    },
    {
      icon: <Smartphone size={32} color={COLORS.amber} />,
      tag: "متابعة من أي مكان",
      title: "لوحة تحكم مباشرة من الموبايل",
      desc: "راقب إيراداتك وأرباح فروعك لحظة بلحظة وأنت خارج المحل ومن أي هاتف.",
      border: COLORS.amber,
      glow: COLORS.amberGlow,
      delay: 35,
    },
  ];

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
        icon={<Sparkles size={22} />}
        text="المنظومة الذكية والتكامل السحابي"
        color={COLORS.cyan}
        glowColor={COLORS.cyanGlow}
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
        مزايا ذكية تضعك في صدارة المنافسة
      </h2>

      {/* 4 Cards Grid */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(2, 1fr)",
          gap: 28,
          width: "100%",
          maxWidth: 1300,
        }}
      >
        {features.map((feat, idx) => {
          const cardSpring = spring({
            frame: frame - feat.delay,
            fps,
            config: { damping: 14, stiffness: 100 },
          });

          const translateY = interpolate(cardSpring, [0, 1], [40, 0]);
          const opacity = interpolate(cardSpring, [0, 0.4, 1], [0, 0.7, 1]);

          return (
            <div
              key={idx}
              style={{
                display: "flex",
                gap: 20,
                alignItems: "flex-start",
                padding: "26px 30px",
                borderRadius: 22,
                background: "rgba(15, 23, 42, 0.8)",
                backdropFilter: "blur(20px)",
                border: `1.5px solid ${feat.border}60`,
                boxShadow: `0 15px 35px rgba(0, 0, 0, 0.5), 0 0 25px ${feat.glow}`,
                transform: `translateY(${translateY}px)`,
                opacity,
              }}
            >
              <div
                style={{
                  width: 60,
                  height: 60,
                  borderRadius: 16,
                  background: "rgba(255, 255, 255, 0.05)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  border: `1.5px solid ${feat.border}50`,
                  flexShrink: 0,
                }}
              >
                {feat.icon}
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                <span
                  style={{
                    alignSelf: "flex-start",
                    fontSize: 13,
                    fontWeight: 800,
                    color: feat.border,
                    background: "rgba(255, 255, 255, 0.05)",
                    padding: "3px 12px",
                    borderRadius: 20,
                  }}
                >
                  {feat.tag}
                </span>

                <h3 style={{ fontSize: 22, fontWeight: 800, color: COLORS.textMain, margin: 0 }}>
                  {feat.title}
                </h3>

                <p style={{ fontSize: 16, color: COLORS.textMuted, lineHeight: 1.5, margin: 0 }}>
                  {feat.desc}
                </p>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
