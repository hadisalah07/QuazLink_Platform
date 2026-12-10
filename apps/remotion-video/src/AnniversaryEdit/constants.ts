import { loadFont as loadCairo } from "@remotion/google-fonts/Cairo";
import { loadFont as loadCinzel } from "@remotion/google-fonts/Cinzel";
import { loadFont as loadGreatVibes } from "@remotion/google-fonts/GreatVibes";
import { loadFont as loadAlexandria } from "@remotion/google-fonts/Alexandria";

export const { fontFamily: FONT_CAIRO } = loadCairo("normal", {
  weights: ["400", "700", "900"],
  subsets: ["arabic", "latin"],
  ignoreTooManyRequestsWarning: true,
});

export const { fontFamily: FONT_CINZEL } = loadCinzel("normal", {
  weights: ["400", "700", "900"],
  subsets: ["latin"],
  ignoreTooManyRequestsWarning: true,
});

export const { fontFamily: FONT_GREAT_VIBES } = loadGreatVibes("normal", {
  weights: ["400"],
  subsets: ["latin"],
  ignoreTooManyRequestsWarning: true,
});

export const { fontFamily: FONT_ALEXANDRIA } = loadAlexandria("normal", {
  weights: ["400", "700", "800"],
  subsets: ["arabic", "latin"],
  ignoreTooManyRequestsWarning: true,
});

export const ANNIVERSARY_COLORS = {
  goldLight: "#FDE68A",
  goldMain: "#F59E0B",
  goldRich: "#D97706",
  roseGold: "#F472B6",
  pearlWhite: "#FFFBEB",
  darkVignette: "rgba(10, 5, 15, 0.75)",
  glowGold: "rgba(245, 158, 11, 0.45)",
  glowRose: "rgba(244, 114, 182, 0.35)",
  glassBg: "rgba(18, 12, 28, 0.65)",
  borderGold: "rgba(245, 158, 11, 0.45)",
};

// Scene cut frames detected from source video
export const SCENE_CUT_FRAMES = [49, 109, 169, 229, 289, 349, 469, 529, 589, 649];
