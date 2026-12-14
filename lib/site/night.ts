// The website's dark surfaces (the Constellation, the Quilt, the month
// calendar): the category colours of lib/site/format.ts made to glow on the
// night background. Dark blue (trips) would vanish on it, so trips are a
// light tint there. `text` on a filled patch, `bright` as text on the night.
import type { Family, FamilyStyle } from "@/lib/appreciation/colors";
import { FAMILY_LABEL } from "./format";

export const NIGHT_BG = "#0A0920";

export type NightStyle = FamilyStyle & { bright: string };

const style = (family: Family, color: string, stitch: string, bright: string): NightStyle => ({ family, label: FAMILY_LABEL[family], color, text: "#000000", stitch, bright });

export const NIGHT_STYLES: Record<Family, NightStyle> = {
  party: style("party", "#EC008C", "#FF8ACB", "#FF6DBF"),
  trip: style("trip", "#8C90FF", "#C9CBFF", "#A9ACFF"),
  culture: style("culture", "#F47B20", "#FFC08F", "#FFA25C"),
  sport: style("sport", "#7AC143", "#C2EBA0", "#9BDD66"),
  social: style("social", "#00AEEF", "#9ADFFB", "#5CCFFF"),
};

export const NIGHT_LINES = Object.fromEntries(Object.values(NIGHT_STYLES).map((s) => [s.family, s.color])) as Record<Family, string>;
