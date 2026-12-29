// Categories and formats as the pages load them (round 2026-11-01); members
// read both (RLS). Hidden ones are included: events keep theirs, the forms
// offer only the active ones (sortedCategories, activeFormats).
import type { Db } from "@/lib/supabase/session";
import type { Category, Format } from "@/lib/formats";
import type { PastEvent } from "@/lib/inspiration";

export async function loadSorting(supabase: Db): Promise<{ categories: Category[]; formats: Format[] }> {
  const [{ data: categories }, { data: formats }] = await Promise.all([
    supabase.from("event_categories").select("id, name, emoji, esn_type, keywords, active, sort").order("sort"),
    supabase.from("event_formats").select("id, name, category_id, type, helpers_needed, location, meeting_point, active, merged_into, album_type, place:drive_series(category, name)").order("name"),
  ]);
  return { categories: categories ?? [], formats: formats ?? [] };
}

/** The previous events (/api/past-events; lib/inspiration.ts), null when they could not be read. `texts`: with their descriptions. */
export async function loadPast(supabase: Db, texts: boolean): Promise<PastEvent[] | null> {
  const { data, error } = await supabase.rpc("inspiration_events");
  if (error) return null;
  const past = data as PastEvent[];
  return texts ? past : past.map((e) => ({ ...e, hook: "", intro: "", venue: "", price: "", photo_folder_url: null }));
}
