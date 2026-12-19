// Loads the coming office hours and Stammtisch with who is on them, and the
// viewer's membership progress (round 2026-12-19). Server only; RLS lets
// every member read both.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import type { DutyKind, DutySlot, MyMembership } from "@/lib/duties";

export async function loadDutySlots(supabase: SupabaseClient<Database>, now: number, weeks = 6): Promise<DutySlot[]> {
  const until = new Date(now + weeks * 7 * 86_400_000).toISOString();
  const { data } = await supabase
    .from("internal_events")
    .select("id, kind, title, starts_at, ends_at, location, helpers_needed, internal_event_people(role, profile_id, profiles(full_name, email))")
    .in("kind", ["office_hour", "stammtisch"])
    .eq("status", "scheduled")
    .gte("starts_at", new Date(now).toISOString())
    .lte("starts_at", until)
    .order("starts_at");
  return (data ?? []).map((e) => {
    const people = (e.internal_event_people ?? []) as Array<{ role: string; profile_id: string; profiles: { full_name: string; email: string } | null }>;
    const who = (role: string) => people.filter((p) => p.role === role).map((p) => ({ id: p.profile_id, name: p.profiles?.full_name || p.profiles?.email || "?" }));
    return {
      id: e.id,
      kind: e.kind as DutyKind,
      title: e.title,
      startsAt: e.starts_at,
      endsAt: e.ends_at,
      location: e.location ?? "",
      helpersNeeded: e.helpers_needed,
      oc: who("oc"),
      helpers: who("helper"),
    };
  });
}

export async function loadMyMembership(supabase: SupabaseClient<Database>, semesterKey: string): Promise<MyMembership | null> {
  const { data } = await supabase.rpc("my_membership", { semester: semesterKey });
  const r = (Array.isArray(data) ? data[0] : data) as { events: number; duties: number; events_needed: number; duties_needed: number; newbie: boolean } | undefined;
  return r ? { events: r.events, duties: r.duties, eventsNeeded: r.events_needed, dutiesNeeded: r.duties_needed, newbie: r.newbie } : null;
}
