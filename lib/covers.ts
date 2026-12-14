// Event cover photos for the public website (2026-12-13): the public bucket
// event-covers (migration 20261213002000), one object per upload
// "<event id>/<uuid>.<ext>". Pure – shared by the upload control, the action
// and the tests.

export const COVER_BUCKET = "event-covers";
/** The bucket's limit (file_size_limit). */
export const COVER_MAX_BYTES = 5 * 1024 * 1024;
export const COVER_TYPES = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/avif": "avif" } as const;
export type CoverType = keyof typeof COVER_TYPES;

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const PATH = new RegExp(`^${UUID}/${UUID}\\.(jpg|png|webp|avif)$`);

export function isCoverPath(path: string): boolean {
  return PATH.test(path);
}

/** A fresh object name for an upload of `type` to `eventId`'s folder. */
export function coverPath(eventId: string, type: CoverType, id: string = crypto.randomUUID()): string {
  return `${eventId}/${id}.${COVER_TYPES[type]}`;
}

/** JPG, PNG, WebP or AVIF up to 5 MB, or why not. */
export function coverProblem(file: { type: string; size: number }): string | null {
  if (!(file.type in COVER_TYPES)) return "Use a JPG, PNG, WebP or AVIF photo (no HEIC – export it as JPG first).";
  if (file.size > COVER_MAX_BYTES) return "The photo is larger than 5 MB – use a smaller copy.";
  return null;
}

/**
 * The public URL of a cover: `<Supabase URL>/storage/v1/object/public/event-covers/<path>`
 * – the shape next.config.ts lets next/image optimise (remotePatterns).
 */
export function coverPublicUrl(path: string, supabaseUrl: string | undefined = process.env.NEXT_PUBLIC_SUPABASE_URL): string | null {
  if (!supabaseUrl || !isCoverPath(path)) return null;
  return `${supabaseUrl.replace(/\/+$/, "")}/storage/v1/object/public/${COVER_BUCKET}/${path}`;
}
