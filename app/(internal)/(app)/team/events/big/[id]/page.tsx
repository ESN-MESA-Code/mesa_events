import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { requirePageRole } from "@/lib/access";
import { createSessionClient } from "@/lib/supabase/session";
import { hasRole } from "@/lib/roles";
import { formatDateTime, formatShortDate, isoToBerlinInput, nowMs } from "@/lib/dates";
import { isBigType, toCall, type AnswerStatus, type Wants } from "@/lib/bigEvents";
import { EVENT_TYPE_LABELS } from "@/lib/labels";
import { Badge, PageHeader, buttonVariants } from "@/components/ui";
import { BigEventStaffing } from "./BigEventStaffing";

export const metadata: Metadata = { title: "Big event · Events team" };

type Person = { full_name: string; email: string } | null;

// One big event for the Events team (round 2026-12-20): its stage, the
// description deadline, the team it has against what it needs, the call
// (open to everyone or to the people invited) and the answers to pick from.
export default async function BigEventPage({ params }: { params: Promise<{ id: string }> }) {
  const viewer = await requirePageRole(["events"], { boardMayRead: true, page: "Events team" });
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const canEdit = hasRole(viewer.roles, "events");
  const supabase = await createSessionClient();
  const { data: event } = await supabase
    .from("events")
    .select("id, title, type, status, starts_at, ends_at, location, ocs_needed, helpers_needed, capacity, cycle_id, description_deadline, chat_space_url")
    .eq("id", id)
    .maybeSingle();
  if (!event || !isBigType(event.type)) notFound();
  const [{ data: team }, { data: call }, { data: invites }, { data: answers }, { data: people }, { data: budget }] = await Promise.all([
    supabase.from("assignments").select("id, profile_id, role, profiles(full_name, email)").eq("event_id", id).eq("status", "active").order("created_at"),
    supabase.from("big_event_calls").select("*").eq("event_id", id).maybeSingle(),
    supabase.from("big_event_invites").select("profile_id, invited_at, profiles(full_name, email)").eq("event_id", id).order("invited_at"),
    supabase.from("big_event_applications").select("profile_id, wants, note, status, created_at, decided_by, profiles(full_name, email)").eq("event_id", id).order("created_at"),
    supabase.from("profiles").select("id, full_name, email").order("full_name"),
    supabase.from("event_budgets").select("status").eq("event_id", id).maybeSingle(),
  ]);
  const name = (p: unknown) => (p as Person)?.full_name ?? "Former member";

  return (
    <>
      <Link href="/team/events/big" className="mb-3 inline-flex items-center gap-1 text-sm font-medium text-gray-500 hover:text-esn">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Big events
      </Link>
      <PageHeader
        title={event.title}
        description={`${EVENT_TYPE_LABELS[event.type]} · ${formatDateTime(event.starts_at)}${event.ends_at ? ` – ${formatShortDate(event.ends_at)}` : ""}${event.location ? ` · ${event.location}` : ""}`}
      >
        <div className="flex flex-wrap items-center gap-2 self-center">
          {!canEdit && <Badge>Read-only</Badge>}
          <Link href={`/events/${id}`} className={buttonVariants({ variant: "outline", size: "sm" })}>
            Event page <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>
      </PageHeader>
      <BigEventStaffing
        canEdit={canEdit}
        now={nowMs()}
        event={{
          id,
          status: event.status,
          ocsNeeded: event.ocs_needed,
          helpersNeeded: event.helpers_needed,
          deadline: event.description_deadline ? isoToBerlinInput(event.description_deadline) : "",
          deadlineText: event.description_deadline ? formatDateTime(event.description_deadline) : null,
          startsAt: isoToBerlinInput(event.starts_at),
          chatUrl: event.chat_space_url,
          budget: budget?.status ?? null,
        }}
        team={(team ?? []).map((a) => ({ id: a.id, profileId: a.profile_id, role: a.role as "oc" | "helper", name: name(a.profiles) }))}
        call={call ? { ...toCall(call), closesInput: call.closes_at ? isoToBerlinInput(call.closes_at) : "", closesText: call.closes_at ? formatDateTime(call.closes_at) : null } : null}
        invites={(invites ?? []).map((i) => ({ profileId: i.profile_id, name: name(i.profiles) }))}
        answers={(answers ?? []).map((a) => ({
          profileId: a.profile_id,
          name: name(a.profiles),
          wants: a.wants as Wants,
          note: a.note,
          status: a.status as AnswerStatus,
          when: formatDateTime(a.created_at),
          decidedBy: a.decided_by,
        }))}
        people={(people ?? []).map((p) => ({ id: p.id, name: p.full_name, email: p.email }))}
      />
    </>
  );
}
