import { loadFont } from "@remotion/google-fonts/Cairo";

export const { fontFamily: CAIRO_FONT } = loadFont("normal", {
  weights: ["400", "700", "800", "900"],
  subsets: ["arabic", "latin"],
  ignoreTooManyRequestsWarning: true,
});

export const COLORS = {
  bgPrimary: "#070b14",
  bgSecondary: "#0f172a",
  cardGlass: "rgba(15, 23, 42, 0.75)",
  borderGlass: "rgba(255, 255, 255, 0.12)",
  borderGlassGlow: "rgba(6, 182, 212, 0.35)",
  
  // Accents
  cyan: "#06b6d4",
  cyanGlow: "rgba(6, 182, 212, 0.4)",
  emerald: "#10b981",
  emeraldGlow: "rgba(16, 185, 129, 0.4)",
  indigo: "#6366f1",
  indigoGlow: "rgba(99, 102, 241, 0.4)",
  amber: "#f59e0b",
  amberGlow: "rgba(245, 158, 11, 0.4)",
  rose: "#f43f5e",
  roseGlow: "rgba(244, 63, 94, 0.4)",
  
  // Text
  textMain: "#f8fafc",
  textMuted: "#94a3b8",
  textDim: "#64748b",
};
