import React from "react";
import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { AlertTriangle, Clock, Database, WifiOff } from "lucide-react";
import { CAIRO_FONT, COLORS } from "../constants";
import { Badge } from "../components/Badge";

export const Scene1Hook: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  // Smooth entrance
  const titleSpring = spring({
    frame,
    fps,
    config: { damping: 12, stiffness: 100 },
  });

  // Fade out at end of scene
  const fadeOut = interpolate(frame, [100, 120], [1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const cards = [
    {
      icon: <Clock size={36} color={COLORS.rose} />,
      title: "بطء الكاشير وطوابير الزبائن",
      desc: "سيستم يعلق ويضيع مبيعاتك في أوقات الذروة",
      delay: 15,
    },
    {
      icon: <WifiOff size={36} color={COLORS.rose} />,
      title: "انقطاع النت يوقف شغلك",
      desc: "النت لما يقطع... كل عمليات البيع والطباعة تقف تماماً",
      delay: 30,
    },
    {
      icon: <Database size={36} color={COLORS.rose} />,
      title: "عجز الخزينة ومشاكل الجرد",
      desc: "صعوبة تتبع السيريالات والضمان ومشاكل تسليم الوردية",
      delay: 45,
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
        padding: "0 100px",
        fontFamily: CAIRO_FONT,
        opacity: fadeOut,
      }}
    >
      {/* Top Warning Badge */}
      <Badge
        icon={<AlertTriangle size={22} />}
        text="واقع إدارة المحلات والأنشطة التجارية في 2026"
        color={COLORS.rose}
        glowColor={COLORS.roseGlow}
        delay={5}
        fontSize={22}
        style={{ marginBottom: 30 }}
      />

      {/* Main Punchy Question */}
      <div
        style={{
          textAlign: "center",
          maxWidth: 1200,
          transform: `scale(${titleSpring})`,
          opacity: titleSpring,
          marginBottom: 50,
        }}
      >
        <h1
          style={{
            fontSize: 56,
            fontWeight: 900,
            lineHeight: 1.25,
            color: COLORS.textMain,
            margin: 0,
          }}
        >
          هل ما زلت تعاني من{" "}
          <span
            style={{
              color: COLORS.rose,
              textShadow: `0 0 35px ${COLORS.roseGlow}`,
              borderBottom: `4px solid ${COLORS.rose}`,
            }}
          >
            مشاكل أنظمة الكاشير التقليدية؟
          </span>
        </h1>
      </div>

      {/* 3 Problem Cards */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(3, 1fr)",
          gap: 28,
          width: "100%",
          maxWidth: 1300,
        }}
      >
        {cards.map((card, idx) => {
          const cardSpring = spring({
            frame: frame - card.delay,
            fps,
            config: { damping: 14, stiffness: 100 },
          });

          const translateY = interpolate(cardSpring, [0, 1], [60, 0]);
          const cardOpacity = interpolate(cardSpring, [0, 0.5, 1], [0, 0.7, 1]);

          return (
            <div
              key={idx}
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                textAlign: "center",
                gap: 16,
                padding: "36px 28px",
                borderRadius: 24,
                background: "rgba(15, 23, 42, 0.75)",
                backdropFilter: "blur(20px)",
                border: `1.5px solid ${COLORS.rose}40`,
                boxShadow: `0 15px 40px -10px rgba(0, 0, 0, 0.6), 0 0 25px ${COLORS.roseGlow}40`,
                transform: `translateY(${translateY}px)`,
                opacity: cardOpacity,
              }}
            >
              <div
                style={{
                  width: 76,
                  height: 76,
                  borderRadius: "50%",
                  background: "rgba(244, 63, 94, 0.12)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  border: `1.5px solid ${COLORS.rose}50`,
                }}
              >
                {card.icon}
              </div>

              <h3
                style={{
                  fontSize: 24,
                  fontWeight: 800,
                  color: COLORS.textMain,
                  margin: 0,
                }}
              >
                {card.title}
              </h3>

              <p
                style={{
                  fontSize: 17,
                  color: COLORS.textMuted,
                  lineHeight: 1.5,
                  margin: 0,
                }}
              >
                {card.desc}
              </p>
            </div>
          );
        })}
      </div>
    </div>
  );
};
