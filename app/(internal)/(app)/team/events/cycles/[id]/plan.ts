// What the Schedule and Ideas tabs show of a month (2026-12-29): its events, the open ideas, and what else is on.
import type { Db } from "@/lib/supabase/session";
import { addMonths, berlinInputToIso, formatDateTime, isoToBerlinInput, nowMs } from "@/lib/dates";
import { shownStatus } from "@/lib/labels";
import { isBigEvent } from "@/lib/publishing";
import type { OtherEvent, PlanEvent, PlanIdea } from "./EventPanels";

type Named = { full_name: string } | null;

export async function loadPlan(supabase: Db, cycle: { id: string; month: string; status: string }): Promise<{ events: PlanEvent[]; ideas: PlanIdea[]; others: OtherEvent[] }> {
  const next = addMonths(cycle.month, 1);
  const from = berlinInputToIso(`${cycle.month}T00:00`);
  const [{ data: rows }, { data: ideaRows }, { data: signups }, { data: rest }] = await Promise.all([
    supabase
      .from("events")
      .select("id, title, type, big, starts_at, ends_at, location, meeting_point, helpers_needed, ocs_needed, status, category_id, format_id, profiles:proposed_by(full_name), assignments(role, status)")
      .eq("cycle_id", cycle.id)
      .neq("status", "dropped")
      .order("starts_at"),
    supabase
      .from("event_ideas")
      .select("id, title, proposed_date, pitch, helpers_needed, ocs_needed, wants_to_oc, type_suggestion, category_id, format_id, profiles:proposer_id(full_name), idea_partners(role, status, profiles(full_name))")
      .eq("status", "proposed")
      .gte("proposed_date", cycle.month)
      .lt("proposed_date", next)
      .order("proposed_date"),
    supabase.rpc("cycle_signups", { cycle: cycle.id }),
    // Outside this month's schedule, but on at the same time.
    supabase
      .from("events")
      .select("id, title, starts_at, ends_at")
      .or(`cycle_id.is.null,cycle_id.neq.${cycle.id}`)
      .not("status", "in", "(dropped,cancelled)")
      .lt("starts_at", berlinInputToIso(`${next}T00:00`))
      .or(`starts_at.gte.${from},ends_at.gte.${from}`)
      .order("starts_at"),
  ]);
  const volunteers = new Map<string, number>();
  for (const s of signups ?? []) volunteers.set(s.event_id, (volunteers.get(s.event_id) ?? 0) + 1);
  const now = nowMs();
  const events = (rows ?? []).map((e): PlanEvent => {
    // The live status once the roster is confirmed (review 2026-11-03 #10).
    const active = (e.assignments ?? []).filter((a) => a.status === "active");
    const short = active.filter((a) => a.role === "oc").length < e.ocs_needed || active.filter((a) => a.role === "helper").length < e.helpers_needed;
    return {
      id: e.id,
      title: e.title,
      type: e.type,
      start: isoToBerlinInput(e.starts_at),
      end: e.ends_at ? isoToBerlinInput(e.ends_at) : "",
      startsIso: e.starts_at,
      startsLabel: formatDateTime(e.starts_at),
      location: e.location ?? "",
      meetingPoint: e.meeting_point ?? "",
      helpers: e.helpers_needed,
      ocs: e.ocs_needed,
      status: cycle.status === "confirmed" ? shownStatus({ status: e.status, startsAt: e.starts_at, endsAt: e.ends_at, short }, now) : e.status,
      proposer: (e.profiles as Named)?.full_name ?? null,
      signups: volunteers.get(e.id) ?? 0,
      categoryId: e.category_id ?? "",
      formatId: e.format_id ?? "",
      big: isBigEvent({ big: e.big, type: e.type }),
      movable: Date.parse(e.starts_at) > now && !["cancelled", "completed"].includes(e.status),
      told: ["confirmed", "understaffed"].includes(e.status),
    };
  });
  // Ideas of one series next to each other (in the order of their first date).
  const first = new Map<string, string>();
  for (const i of ideaRows ?? []) if (i.format_id && !first.has(i.format_id)) first.set(i.format_id, i.proposed_date);
  const place = (i: { format_id: string | null; proposed_date: string }) => (i.format_id ? `${first.get(i.format_id)}|${i.format_id}|${i.proposed_date}` : i.proposed_date);
  const ideas = [...(ideaRows ?? [])]
    .sort((a, b) => (place(a) < place(b) ? -1 : place(a) > place(b) ? 1 : 0))
    .map(
      (i): PlanIdea => ({
        id: i.id,
        title: i.title,
        date: i.proposed_date,
        pitch: i.pitch,
        helpers: i.helpers_needed,
        ocs: i.ocs_needed,
        partners: (i.idea_partners ?? []).map((p) => ({ name: (p.profiles as Named)?.full_name ?? "?", role: p.role as "oc" | "helper", status: p.status })),
        wantsToOc: i.wants_to_oc,
        proposer: (i.profiles as Named)?.full_name ?? "",
        type: i.type_suggestion,
        categoryId: i.category_id ?? "",
        formatId: i.format_id ?? "",
      })
    );
  return { events, ideas, others: (rest ?? []).map((e) => ({ id: e.id, title: e.title, start: isoToBerlinInput(e.starts_at), end: e.ends_at ? isoToBerlinInput(e.ends_at) : "" })) };
}
