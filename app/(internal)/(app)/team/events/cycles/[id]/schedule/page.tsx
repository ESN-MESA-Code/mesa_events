import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { requirePageRole } from "@/lib/access";
import { createSessionClient } from "@/lib/supabase/session";
import { berlinDate, nowMs } from "@/lib/dates";
import { hasRole } from "@/lib/roles";
import { loadPast, loadSorting } from "@/lib/sortingLoad";
import { Planner } from "../Planner";
import { loadPlan } from "../plan";

export const metadata: Metadata = { title: "Month schedule" };

// The cycle's schedule: the month with its open ideas beside it (Planner). The ideas also have their own tab, with the
// ones decided (round 2026-11-03).
export default async function CyclePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const viewer = await requirePageRole(["events"], { boardMayRead: true, hide: true });
  const canEdit = hasRole(viewer.roles, "events");
  const supabase = await createSessionClient();
  const { data: cycle } = await supabase.from("planning_cycles").select("id, month, status").eq("id", id).maybeSingle();
  if (!cycle) notFound();
  const editable = canEdit && ["planning", "form_open"].includes(cycle.status);
  const [plan, sorting, past] = await Promise.all([loadPlan(supabase, cycle), loadSorting(supabase), editable ? loadPast(supabase) : []]);
  return <Planner cycleId={cycle.id} month={cycle.month} today={berlinDate(new Date(nowMs()).toISOString())} {...plan} {...sorting} past={past} canEdit={canEdit} editable={editable} />;
}
