// What kind of event a public photo album shows, in brackets at the end of its name (2026-12-27, asked for by the
// team: "2023-06-02 Dresden" could be anything): "2026-11-25 Ballet (Culture)", "2026-10-23 Berlin (Weekend Trip)".
// Exactly one of eight. The Events team can set it on a series (International Dinner is Culture, other food is
// Social); else it follows from the place in Drive, then from the event's category. Trips and hikes come first.
// Unknown stays unknown: no type until there is a place or a category. Internal and network events have none.
// Pure (tests/unit/albumType.test.ts).
import { suggestSeriesCategory, type SeriesInput } from "@/lib/workspace";

export const ALBUM_TYPES = ["Social", "Culture", "Sport", "Party", "Hike", "Day Trip", "Weekend Trip", "Social Impact"] as const;
export type AlbumType = (typeof ALBUM_TYPES)[number];

const BY_PLACE: Record<string, AlbumType> = { "Weekend Trips": "Weekend Trip", Hikes: "Hike", "Day Trips": "Day Trip" };
/** Read from the category's name, as the Events team may word it; every other one is Social. */
const BY_CATEGORY: Array<[RegExp, AlbumType]> = [
  [/social impact|volunteer/i, "Social Impact"],
  [/\b(sports?|dance|yoga)\b/i, "Sport"],
  [/\bparty\b|nightlife/i, "Party"],
  [/museum|culture|festival|tradition|city tour/i, "Culture"],
];

export interface AlbumInput extends SeriesInput {
  /** The category folder the event's workspace lies in, once somebody has said the series. */
  place: string | null;
}

/** Internal and network events, whatever their series says. */
const withoutAny = (i: AlbumInput) => i.audience === "members" || ["Network Events", "Internal Events"].includes(i.place ?? suggestSeriesCategory(i));

export function suggestAlbumType(i: AlbumInput): AlbumType | null {
  if (withoutAny(i)) return null;
  const place = i.place ?? suggestSeriesCategory(i);
  if (BY_PLACE[place]) return BY_PLACE[place];
  return i.category ? (BY_CATEGORY.find(([re]) => re.test(i.category!))?.[1] ?? "Social") : null;
}

/** What the series says, else the suggestion; internal and network events never have one. */
export const albumTypeOf = (i: AlbumInput, set: string | null | undefined): AlbumType | null =>
  withoutAny(i) ? null : (ALBUM_TYPES.find((t) => t === set) ?? suggestAlbumType(i));

const ENDING = new RegExp(`\\s*\\((?:${ALBUM_TYPES.join("|")})\\)\\s*$`, "i");
/** The name without its type. */
export const withoutType = (name: string) => name.replace(ENDING, "") || name;
/** One type, also when the title says one already. */
export const withType = (name: string, type: AlbumType | null) => (type ? `${withoutType(name)} (${type})` : name);
