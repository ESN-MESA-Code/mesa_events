import type { Metadata } from "next";
import { requirePageRole } from "@/lib/access";
import { createSessionClient } from "@/lib/supabase/session";
import { addMonths, monthOf, monthStartIso, nowMs } from "@/lib/dates";
import { hasRole, isExecutive } from "@/lib/roles";
import { AHEAD_MONTHS, PUBLISHABLE_STATUSES } from "@/lib/publishing";
import { PageHeader } from "@/components/ui";
import { CommsTabs } from "@/components/CommsTabs";
import { CommsTodos, type CommsTodo } from "@/components/comms/CommsTodos";

export const metadata: Metadata = { title: "Advertising to-dos" };

const DAY = 86_400_000;

// Comms' advertising to-do list (round 2026-12-19): in place of the posting
// schedule, who advertises which event where and when, ticked off when done.
export default async function CommsTodoPage({ searchParams }: { searchParams: Promise<{ event?: string }> }) {
  const viewer = await requirePageRole(["comms", "events"], { boardMayRead: true, page: "Advertising to-dos" });
  const canEdit = hasRole(viewer.roles, "comms");
  const sp = await searchParams;
  const now = nowMs();
  const nowIso = new Date(now).toISOString();
  const supabase = await createSessionClient();
  const [{ data: open }, { data: done }, { data: events }, { data: team }] = await Promise.all([
    supabase.from("comms_todos").select("*, events(title)").is("done_at", null).order("due_at").limit(300),
    supabase.from("comms_todos").select("*, events(title)").not("done_at", "is", null).gte("done_at", new Date(now - 30 * DAY).toISOString()).order("done_at", { ascending: false }).limit(200),
    supabase
      .from("events")
      .select("id, title, starts_at")
      .in("status", ["draft", ...PUBLISHABLE_STATUSES])
      .eq("source", "platform")
      .gte("starts_at", nowIso)
      .lt("starts_at", monthStartIso(addMonths(monthOf(nowIso), AHEAD_MONTHS + 1)))
      .order("starts_at"),
    supabase.rpc("comms_team"),
  ]);
  const toTodo = (r: NonNullable<typeof open>[number]): CommsTodo => ({
    id: r.id,
    eventId: r.event_id,
    eventTitle: r.events?.title ?? null,
    what: r.what,
    assignee: r.assignee_email,
    dueAt: r.due_at,
    note: r.note,
    doneAt: r.done_at,
    doneBy: r.done_by,
  });
  const preset = /^[0-9a-f-]{36}$/.test(sp.event ?? "") && (events ?? []).some((e) => e.id === sp.event) ? sp.event! : null;
  return (
    <>
      <PageHeader title="Comms" description="Who posts what, where and when – tick it off when it is out. The platform posts nothing itself." />
      <CommsTabs current="todo" month={null} executive={isExecutive(viewer.roles)} />
      <CommsTodos
        open={(open ?? []).map(toTodo)}
        done={(done ?? []).map(toTodo)}
        events={(events ?? []).map((e) => ({ id: e.id, title: e.title, startsAt: e.starts_at }))}
        team={team ?? []}
        me={viewer.email}
        canEdit={canEdit}
        now={now}
        presetEvent={preset}
      />
    </>
  );
}
