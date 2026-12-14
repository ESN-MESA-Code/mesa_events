// The website's light, colourful look (2026-12-14: "we want to be happy"):
// white pages with soft glows in the five ESN colours.
// The category colours are those of lib/site/format.ts; `text` goes on a
// filled patch, `strong` is the same hue dark enough for text on white.
import type { SiteTone } from "@/content/site/photos";
import type { Family, FamilyStyle } from "@/lib/appreciation/colors";
import { FAMILY_LABEL } from "./format";

/** One ESN colour per page: `glow` the colour, `second` its quiet companion, `pale` for cards, `strong` for text (≥ 4.5:1 on `pale`). */
export const TINT: Record<SiteTone, { glow: string; second: string; pale: string; strong: string }> = {
  blue: { glow: "#6C72FF", second: "#00AEEF", pale: "#EFF0FD", strong: "#2E3192" },
  cyan: { glow: "#00AEEF", second: "#7AC143", pale: "#E6F7FE", strong: "#006A94" },
  magenta: { glow: "#EC008C", second: "#F47B20", pale: "#FEECF6", strong: "#B8006D" },
  green: { glow: "#7AC143", second: "#00AEEF", pale: "#EFF8E8", strong: "#37700F" },
  orange: { glow: "#F47B20", second: "#EC008C", pale: "#FEF1E7", strong: "#A84600" },
};

const TONE_OF: Record<Family, SiteTone> = { party: "magenta", trip: "blue", culture: "orange", sport: "green", social: "cyan" };
export const toneOf = (f: Family | null): SiteTone => TONE_OF[f ?? "social"];

export type BrightStyle = FamilyStyle & { strong: string };
const style = (family: Family, color: string, text: string, stitch: string): BrightStyle => ({ family, label: FAMILY_LABEL[family], color, text, stitch, strong: TINT[TONE_OF[family]].strong });

export const BRIGHT_STYLES: Record<Family, BrightStyle> = {
  party: style("party", "#EC008C", "#000000", "#FFC2E4"),
  trip: style("trip", "#2E3192", "#FFFFFF", "#A9ACFF"),
  culture: style("culture", "#F47B20", "#000000", "#FFDDC2"),
  sport: style("sport", "#7AC143", "#000000", "#DDF3C9"),
  social: style("social", "#00AEEF", "#000000", "#C2ECFC"),
};

export const BRIGHT_LINES = Object.fromEntries(Object.values(BRIGHT_STYLES).map((s) => [s.family, s.color])) as Record<Family, string>;
