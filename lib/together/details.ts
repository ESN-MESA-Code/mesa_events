// Per-event extras of the Quilt and the Constellation: together_details()
// (migration 20261213003000) – each event's end, returning check-ins and
// country codes. Totals only; members only.
import type { Db } from "@/lib/supabase/session";
import type { EventDetails } from "@/lib/together/quilt";

export async function loadTogetherDetails(supabase: Db, semester?: string): Promise<EventDetails[]> {
  const { data, error } = await supabase.rpc("together_details", semester ? { semester } : {});
  if (error) throw new Error(`together details: ${error.message}`);
  return (data ?? []) as unknown as EventDetails[];
}
