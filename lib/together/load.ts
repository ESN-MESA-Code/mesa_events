// Semester Wrapped (M3): a typed wrapper of wrapped_me() (migration
// 20261213000400). The Quilt, the Constellation and show mode were removed
// in round 2026-12-19.
import type { Db } from "@/lib/supabase/session";
import type { Family } from "@/lib/appreciation/colors";

export interface SemesterJson {
  id: string;
  label: string;
  starts_on: string;
  ends_on: string;
  weeks?: number;
  /** null when the semester is not the current one. */
  current_week?: number | null;
}

export type WrappedData =
  | { available: false; opens_on: string; semester: SemesterJson }
  | {
      available: true;
      opens_on: string;
      semester: SemesterJson;
      name: string;
      first_name: string;
      events: { id: string; title: string; starts_at: string; family: Family; category: string | null; role: "oc" | "helper"; week: number }[];
      events_count: number;
      oc_count: number;
      helper_count: number;
      people_worked_with: number;
      first_time_oc: { event_id: string; title: string; starts_at: string } | null;
      notes_received: number;
      notes_from_participants: number;
    };

/** The viewer's own Semester Wrapped (open in the last 2 weeks of the semester and for earlier ones). */
export async function loadWrapped(supabase: Db, semester?: string): Promise<WrappedData> {
  const { data, error } = await supabase.rpc("wrapped_me", semester ? { semester } : {});
  if (error) throw new Error(`wrapped: ${error.message}`);
  return data as unknown as WrappedData;
}
