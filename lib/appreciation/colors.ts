// Category colour families of the appreciation visuals (Quilt, Constellation,
// show mode, the public site's event rail): event_categories.family
// (migration 20261213000100). Colours from the ESN palette / the spec's
// "Visual design" table; text on a patch is white only on magenta and
// navy (contrast ≥ 4.5:1), dark ink on every other colour. Pure.

export const FAMILIES = ["party", "trip", "culture", "sport", "social"] as const;
export type Family = (typeof FAMILIES)[number];

export const INK = "#1D1B3A";
export const NAVY = "#2E3192";
/** Quilt / Constellation / show mode background. */
export const NIGHT = "#16143A";
export const MUTED = "#5E5A72";
export const PAPER = "#F6F3EE";
export const WHITE = "#FFFFFF";
/** Note card backgrounds, cycled for variety (no meaning). */
export const NOTE_TINTS = ["#FFF1E3", "#E3F5FC", "#FBE3F1", "#EEF6E2"] as const;

export interface FamilyStyle {
  family: Family;
  /** "Party", "Trips", … (legend, chips) */
  label: string;
  /** Patch / chip background. */
  color: string;
  /** Text on `color`. */
  text: string;
  /** A lighter shade for the attendee stitches on a patch. */
  stitch: string;
}

export const FAMILY_STYLES: Record<Family, FamilyStyle> = {
  party: { family: "party", label: "Party", color: "#EC008C", text: WHITE, stitch: "#F466B5" },
  trip: { family: "trip", label: "Trips", color: "#00AEEF", text: INK, stitch: "#66CEF5" },
  culture: { family: "culture", label: "Culture", color: "#F47B20", text: INK, stitch: "#F8A86B" },
  sport: { family: "sport", label: "Sports", color: "#7AC143", text: INK, stitch: "#A9D888" },
  social: { family: "social", label: "Social", color: "#A9A6F5", text: INK, stitch: "#CBC9F9" },
};

export function isFamily(value: unknown): value is Family {
  return typeof value === "string" && (FAMILIES as readonly string[]).includes(value);
}

/** The style of a family; unknown or missing families are "social". */
export function familyStyle(family: string | null | undefined): FamilyStyle {
  return FAMILY_STYLES[isFamily(family) ? family : "social"];
}

/** WCAG relative luminance of "#RRGGBB". */
export function luminance(hex: string): number {
  const v = hex.replace("#", "");
  const [r, g, b] = [0, 2, 4].map((i) => {
    const c = parseInt(v.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio of two "#RRGGBB" colours. */
export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}
