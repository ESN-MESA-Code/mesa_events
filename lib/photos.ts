// Event photo folders in the photo drive. Pure, so the names are unit-tested
// (tests/unit/photos.test.ts). Since 2026-12-25 one structure for public and
// internal events, below the drive itself (no category folders – Drive's
// search finds events by type):
//
//   <DRIVE_PHOTOS_FOLDER_ID>/Public Events/<semester>/<yyyy-MM-dd Event title>
//   <DRIVE_PHOTOS_FOLDER_ID>/Internal Events/<semester>/<yyyy-MM-dd Event title>
//   semester: "2026 SoSe" = April–September, "2026 WiSe" = October–March (named
//   after the year it starts in), so the folders sort by time.

import { folderTitle } from "@/lib/folderName";

const pad2 = (n: number) => String(n).padStart(2, "0");

/** "2026-11-02" → { key: "2026-2", name: "WiSe 26/27" }; "2026-05-01" → { key: "2026-1", name: "SoSe 26" } (the bot's Sheet tabs). */
export function semesterOf(iso: string): { key: string; name: string } {
  const y = Number(iso.slice(0, 4));
  const m = Number(iso.slice(5, 7));
  const yy = (n: number) => pad2(n % 100);
  if (m >= 4 && m <= 9) return { key: `${y}-1`, name: `SoSe ${yy(y)}` };
  const start = m >= 10 ? y : y - 1;
  return { key: `${start}-2`, name: `WiSe ${yy(start)}/${yy(start + 1)}` };
}

/** "2026 SoSe" (April–September) / "2026 WiSe" (October 2026 – March 2027): the semester folders. */
export function semesterFolderName(iso: string): string {
  const y = Number(iso.slice(0, 4));
  const m = Number(iso.slice(5, 7));
  if (m >= 4 && m <= 9) return `${y} SoSe`;
  return `${m >= 10 ? y : y - 1} WiSe`;
}

/** The semester a folder's name means, however it is written: "WiSe_26-27", "Wise_26", "26/27 WiSe" → "2026 WiSe". Null: none. */
export function semesterMeant(name: string): string | null {
  const year = "(\\d{4}|\\d{2})(?:\\s*[/_–-]\\s*(?:\\d{4}|\\d{2}))?";
  const season = "(wise|ws|winter|sose|ss|summer|sommer)(?:semester)?";
  const m = new RegExp(`^${season}[\\s_-]*${year}$|^${year}[\\s_-]*${season}$`, "i").exec(name.trim());
  if (!m) return null;
  const [word, y] = m[1] ? [m[1], m[2]!] : [m[4]!, m[3]!];
  return `${y.length === 2 ? `20${y}` : y} ${/^w/i.test(word) ? "WiSe" : "SoSe"}`;
}

/** "2026-11-02 Pub quiz": the event's folder, the title without what the date says already (lib/folderName.ts). */
export function photoFolderName(dateIso: string, title: string, end?: string | null): string {
  return `${dateIso} ${folderTitle(title, { start: dateIso, end })}`.trim();
}

/** The name folders got until 2026-12-27, with the title as it is: those keep it until their event changes. */
export function plainFolderName(dateIso: string, title: string): string {
  return `${dateIso} ${title.replace(/\s+/g, " ").trim().replace(/[\\/]/g, "-")}`.trim();
}

/** The photo drive's top folders; "Network Events" and "Training" next to them are kept by hand. */
export const PHOTO_AREAS = { public: "Public Events", internal: "Internal Events" } as const;

/** The path below the photo drive's root: [area, semester, event folder]. Events for members only are internal. */
export function photoFolderPath(dateIso: string, title: string, audience: string): [string, string, string] {
  return [audience === "members" ? PHOTO_AREAS.internal : PHOTO_AREAS.public, semesterFolderName(dateIso), photoFolderName(dateIso, title)];
}

/** A Drive folder's address. */
export const driveFolderUrl = (id: string) => `https://drive.google.com/drive/folders/${id}`;

export interface PhotoFolderState {
  folder_url: string | null;
  photo_count: number | null;
  counted_at: string | null;
  marked_uploaded_at: string | null;
  /** "No photos taken" (round 2026-11-07). */
  no_photos_at?: string | null;
}

/** Photos count as handed in: a file in the folder, ticked by hand, or "No photos taken" (as private.photos_in()). */
export function photosIn(f: Pick<PhotoFolderState, "photo_count" | "marked_uploaded_at" | "no_photos_at"> | null | undefined): boolean {
  return !!f && ((f.photo_count ?? 0) > 0 || !!f.marked_uploaded_at || !!f.no_photos_at);
}
