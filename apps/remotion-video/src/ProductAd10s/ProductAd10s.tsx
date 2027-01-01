import React from "react";
import {
  AbsoluteFill,
  Img,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { loadFont } from "@remotion/google-fonts/Cairo";

const { fontFamily } = loadFont();

export interface ProductAd10sProps {
  badge?: string;
  hookTitle?: string;
  productName?: string;
  subtitle?: string;
  oldPrice?: string;
  newPrice?: string;
  discountLabel?: string;
  features?: string[];
  ctaHeadline?: string;
  ctaText?: string;
  brandName?: string;
  website?: string;
  accentColor?: string;
  productImage?: string;
  // Per-element visibility toggles (configurable from Workflow & Studio)
  showBadge?: boolean;
  showBrandHeader?: boolean;
  showPrice?: boolean;
  showDiscount?: boolean;
  showFeatures?: boolean;
  showCtaButton?: boolean;
  showWebsite?: boolean;
}

export const ProductAd10s: React.FC<ProductAd10sProps> = ({
  badge = "🔥 عرض لفترة محدودة",
  hookTitle = "قدّمي أكلتك بسخونة وفخامة!",
  productName = "طقم سخان بوفيه زجاجي فاخر Borcam",
  subtitle = "تصميم أنيق • حامل ستانلس وشموع • مثالي للعزومات",
  oldPrice = "1,450 ج.م",
  newPrice = "1,150 ج.م",
  discountLabel = "خصم 21%",
  features = ["✓ زجاج حراري أصلي", "✓ حامل مع شموع", "✓ غطاء محكم"],
  ctaHeadline = "خلّي سفرتك تحكي عن شياكتك!",
  ctaText = "اطلب الآن عبر واتساب",
  brandName = "House Of Glass",
  website = "app.quazlink.site",
  accentColor = "#10b981",
  productImage = "real_product.jpg",
  showBadge = true,
  showBrandHeader = true,
  showPrice = true,
  showDiscount = true,
  showFeatures = true,
  showCtaButton = true,
  showWebsite = true,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const imgSrc =
    productImage.startsWith("http") || productImage.startsWith("data:")
      ? productImage
      : staticFile(productImage);

  const glowX = interpolate(frame, [0, 300], [18, 82]);
  const glowY = interpolate(frame, [0, 300], [20, 75]);

  // Phase 1: Hook (0 - 78 frames / 0 - 2.6s)
  const hookSpring = spring({ frame, fps, config: { damping: 14, stiffness: 110 } });
  const hookOpacity = interpolate(frame, [0, 12, 64, 80], [0, 1, 1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const bgZoom = interpolate(frame, [0, 82], [1.02, 1.14], {
    extrapolateRight: "clamp",
  });

  // Phase 2: Product Showcase + Price Drop (68 - 224 frames / 2.2s - 7.4s)
  const cardIn = spring({ frame: frame - 66, fps, config: { damping: 13, stiffness: 100 } });
  const cardOpacity = interpolate(frame, [66, 82, 208, 226], [0, 1, 1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const cardY = interpolate(cardIn, [0, 1], [110, 0]);
  const imgKenBurns = interpolate(frame, [68, 224], [1.0, 1.09], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const priceIn = spring({ frame: frame - 108, fps, config: { damping: 11, stiffness: 140 } });
  const priceScale = interpolate(priceIn, [0, 1], [0.5, 1]);

  // Phase 3: CTA Outro (214 - 300 frames / 7.1s - 10s)
  const ctaIn = spring({ frame: frame - 214, fps, config: { damping: 12, stiffness: 110 } });
  const ctaOpacity = interpolate(frame, [214, 232], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const pulse = 1 + Math.sin((frame - 220) / 6) * 0.035;

  const progress = interpolate(frame, [0, 300], [0, 100], {
    extrapolateRight: "clamp",
  });

  const hasOldPrice = Boolean(oldPrice && oldPrice.trim());
  const hasNewPrice = Boolean(newPrice && newPrice.trim());

  return (
    <AbsoluteFill
      dir="rtl"
      style={{
        fontFamily,
        backgroundColor: "#060b14",
        color: "#f8fafc",
        overflow: "hidden",
      }}
    >
      {/* Dynamic Gradient Blobs */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          background: `radial-gradient(circle at ${glowX}% ${glowY}%, ${accentColor}44 0%, transparent 48%), radial-gradient(circle at ${100 - glowX}% ${100 - glowY}%, #06b6d438 0%, transparent 48%)`,
        }}
      />

      {/* Top Story Progress Bar */}
      <div
        style={{
          position: "absolute",
          top: 56,
          left: 48,
          right: 48,
          height: 8,
          borderRadius: 999,
          background: "rgba(255,255,255,0.16)",
          overflow: "hidden",
          zIndex: 30,
        }}
      >
        <div
          style={{
            height: "100%",
            width: `${progress}%`,
            borderRadius: 999,
            background: `linear-gradient(90deg, ${accentColor}, #22d3ee)`,
          }}
        />
      </div>

      {/* Brand Header (Optional) */}
      {showBrandHeader && brandName && (
        <div
          style={{
            position: "absolute",
            top: 94,
            left: 0,
            right: 0,
            display: "flex",
            justifyContent: "center",
            alignItems: "center",
            gap: 16,
            zIndex: 30,
          }}
        >
          <Img
            src={staticFile("logo.png")}
            style={{
              width: 54,
              height: 54,
              borderRadius: 14,
              boxShadow: `0 0 24px ${accentColor}66`,
            }}
          />
          <span
            style={{
              fontSize: 34,
              fontWeight: 800,
              textShadow: "0 4px 20px rgba(0,0,0,0.8)",
            }}
          >
            {brandName}
          </span>
        </div>
      )}

      {/* SCENE 1: FULL-BLEED REAL PRODUCT HOOK */}
      {frame < 84 && (
        <AbsoluteFill style={{ opacity: hookOpacity }}>
          <Img
            src={imgSrc}
            style={{
              position: "absolute",
              inset: 0,
              width: "100%",
              height: "100%",
              objectFit: "cover",
              transform: `scale(${bgZoom})`,
            }}
          />
          <div
            style={{
              position: "absolute",
              inset: 0,
              background:
                "linear-gradient(180deg, rgba(6,11,20,0.72) 0%, rgba(6,11,20,0.18) 38%, rgba(6,11,20,0.88) 88%)",
            }}
          />
          <AbsoluteFill
            style={{
              justifyContent: "flex-end",
              alignItems: "center",
              padding: "0 64px 190px",
              transform: `scale(${interpolate(hookSpring, [0, 1], [0.9, 1])})`,
            }}
          >
            {showBadge && badge && (
              <div
                style={{
                  padding: "14px 36px",
                  borderRadius: 999,
                  background: "rgba(239,68,68,0.92)",
                  color: "#fff",
                  fontSize: 34,
                  fontWeight: 900,
                  marginBottom: 28,
                  boxShadow: "0 12px 35px rgba(239,68,68,0.45)",
                }}
              >
                {badge}
              </div>
            )}
            <div
              style={{
                fontSize: 78,
                fontWeight: 900,
                textAlign: "center",
                lineHeight: 1.25,
                textShadow: "0 10px 40px rgba(0,0,0,0.85)",
              }}
            >
              {hookTitle}
            </div>
            <div
              style={{
                marginTop: 22,
                fontSize: 34,
                color: "#e2e8f0",
                textAlign: "center",
                fontWeight: 700,
                textShadow: "0 4px 18px rgba(0,0,0,0.85)",
              }}
            >
              {subtitle}
            </div>
          </AbsoluteFill>
        </AbsoluteFill>
      )}

      {/* SCENE 2: REAL PRODUCT SHOWCASE CARD */}
      {frame >= 62 && frame < 230 && (
        <AbsoluteFill
          style={{
            justifyContent: "center",
            alignItems: "center",
            padding: "145px 56px 76px",
            opacity: cardOpacity,
            transform: `translateY(${cardY}px)`,
          }}
        >
          <div
            style={{
              width: "100%",
              borderRadius: 44,
              padding: 36,
              background: "linear-gradient(160deg, rgba(15,23,42,0.94), rgba(6,78,59,0.42))",
              border: `2px solid ${accentColor}77`,
              boxShadow: `0 30px 90px rgba(0,0,0,0.65), 0 0 60px ${accentColor}28`,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: 24,
            }}
          >
            {/* Real Product Image Frame */}
            <div
              style={{
                position: "relative",
                width: "100%",
                height: showPrice || showFeatures ? 760 : 980,
                borderRadius: 34,
                overflow: "hidden",
                background: "#f8fafc",
                border: "2px solid rgba(255,255,255,0.22)",
                boxShadow: "0 18px 45px rgba(0,0,0,0.45)",
              }}
            >
              <Img
                src={imgSrc}
                style={{
                  width: "100%",
                  height: "100%",
                  objectFit: "cover",
                  transform: `scale(${imgKenBurns})`,
                }}
              />
              {showDiscount && discountLabel && (
                <div
                  style={{
                    position: "absolute",
                    top: 26,
                    right: 26,
                    padding: "12px 28px",
                    borderRadius: 999,
                    background: "#ef4444",
                    color: "#fff",
                    fontSize: 32,
                    fontWeight: 900,
                    boxShadow: "0 10px 28px rgba(239,68,68,0.5)",
                  }}
                >
                  {discountLabel}
                </div>
              )}
            </div>

            <div
              style={{
                fontSize: 48,
                fontWeight: 900,
                textAlign: "center",
                lineHeight: 1.3,
              }}
            >
              {productName}
            </div>

            {/* Optional Animated Price Block */}
            {showPrice && hasNewPrice && (
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  transform: `scale(${priceScale})`,
                }}
              >
                {showDiscount && hasOldPrice && (
                  <div
                    style={{
                      fontSize: 38,
                      color: "#94a3b8",
                      textDecoration: "line-through",
                      fontWeight: 700,
                    }}
                  >
                    {oldPrice}
                  </div>
                )}
                <div
                  style={{
                    fontSize: 92,
                    fontWeight: 900,
                    color: accentColor,
                    textShadow: `0 0 40px ${accentColor}66`,
                    lineHeight: 1.08,
                  }}
                >
                  {newPrice}
                </div>
              </div>
            )}

            {/* Optional Feature Chips */}
            {showFeatures && Array.isArray(features) && features.length > 0 && (
              <div
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  justifyContent: "center",
                  gap: 14,
                }}
              >
                {features.slice(0, 3).map((feat, idx) => {
                  const featIn = interpolate(frame, [128 + idx * 10, 144 + idx * 10], [0, 1], {
                    extrapolateLeft: "clamp",
                    extrapolateRight: "clamp",
                  });
                  return (
                    <div
                      key={idx}
                      style={{
                        opacity: featIn,
                        padding: "12px 24px",
                        borderRadius: 18,
                        background: "rgba(255,255,255,0.09)",
                        border: "1px solid rgba(255,255,255,0.2)",
                        fontSize: 27,
                        fontWeight: 700,
                        color: "#f1f5f9",
                      }}
                    >
                      {feat}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </AbsoluteFill>
      )}

      {/* SCENE 3: CTA OUTRO */}
      {frame >= 210 && (
        <AbsoluteFill
          style={{
            justifyContent: "center",
            alignItems: "center",
            padding: "0 68px",
            opacity: ctaOpacity,
            transform: `scale(${interpolate(ctaIn, [0, 1], [0.9, 1])})`,
          }}
        >
          <div
            style={{
              width: 300,
              height: 300,
              borderRadius: 56,
              overflow: "hidden",
              border: `4px solid ${accentColor}`,
              marginBottom: 44,
              boxShadow: `0 0 80px ${accentColor}66`,
            }}
          >
            <Img src={imgSrc} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
          </div>

          <div
            style={{
              fontSize: 60,
              fontWeight: 900,
              textAlign: "center",
              lineHeight: 1.3,
              marginBottom: 20,
            }}
          >
            {ctaHeadline}
          </div>

          {showPrice && hasNewPrice && (
            <div style={{ fontSize: 44, fontWeight: 800, color: accentColor, marginBottom: 56 }}>
              {showDiscount && hasOldPrice ? (
                <>
                  {newPrice} بدلاً من{" "}
                  <span style={{ color: "#94a3b8", textDecoration: "line-through" }}>
                    {oldPrice}
                  </span>
                </>
              ) : (
                newPrice
              )}
            </div>
          )}

          {showCtaButton && ctaText && (
            <div
              style={{
                padding: "28px 66px",
                borderRadius: 999,
                background: `linear-gradient(135deg, ${accentColor}, #06b6d4)`,
                color: "#020617",
                fontSize: 44,
                fontWeight: 900,
                transform: `scale(${pulse})`,
                boxShadow: `0 20px 60px ${accentColor}66`,
              }}
            >
              {ctaText}
            </div>
          )}

          {showWebsite && website && (
            <div style={{ marginTop: 42, fontSize: 32, color: "#94a3b8", fontWeight: 600 }}>
              {website}
            </div>
          )}
        </AbsoluteFill>
      )}
    </AbsoluteFill>
  );
};
