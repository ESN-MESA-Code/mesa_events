import Link from "@/components/Link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { ArrowLeft, ExternalLink, Lock } from "lucide-react";
import { createSessionClient } from "@/lib/supabase/session";
import { formatDateTime, formatShortDate, isoToBerlinInput, nowMs } from "@/lib/dates";
import { onOwnTrack, toCall, type AnswerStatus, type Wants } from "@/lib/bigEvents";
import { EVENT_TYPE_LABELS } from "@/lib/labels";
import { Badge, PageHeader, buttonVariants } from "@/components/ui";
import { BigEventStaffing } from "./BigEventStaffing";
import { RemoveTrackEvent } from "./RemoveTrackEvent";
import { RunAgain } from "./RunAgain";

type Person = { full_name: string; email: string } | null;

/**
 * One event on the own track, for its planners (round 2026-12-20; shared
 * with internal events 2026-12-21): its stage, the description deadline,
 * the team it has against what it needs, the call (open to everyone or to
 * the people invited) and the answers to pick from – and "Run it again".
 * The Events team plans trips and specials (/team/events/big), HR and the
 * Board internal events (/team/internal/events); `which` says which list
 * the page belongs to, and an event of the other list is not found here.
 */
export async function TrackEventPage({ id, which, canEdit }: { id: string; which: "big" | "internal"; canEdit: boolean }) {
  if (!z.uuid().safeParse(id).success) notFound();
  const supabase = await createSessionClient();
  const { data: event } = await supabase
    .from("events")
    .select("id, title, type, audience, status, starts_at, ends_at, location, ocs_needed, helpers_needed, capacity, cycle_id, source, description_deadline, chat_space_url")
    .eq("id", id)
    .maybeSingle();
  if (!event || !onOwnTrack(event) || (which === "internal") !== (event.audience === "members")) notFound();
  const [{ data: team }, { data: call }, { data: invites }, { data: answers }, { data: people }, { data: budget }] = await Promise.all([
    supabase.from("assignments").select("id, profile_id, role, profiles(full_name, email)").eq("event_id", id).eq("status", "active").order("created_at"),
    supabase.from("big_event_calls").select("*").eq("event_id", id).maybeSingle(),
    supabase.from("big_event_invites").select("profile_id, invited_at, profiles(full_name, email)").eq("event_id", id).order("invited_at"),
    supabase.from("big_event_applications").select("profile_id, wants, note, status, created_at, decided_by, profiles(full_name, email)").eq("event_id", id).order("created_at"),
    supabase.from("profiles").select("id, full_name, email").order("full_name"),
    supabase.from("event_budgets").select("status").eq("event_id", id).maybeSingle(),
  ]);
  const name = (p: unknown) => (p as Person)?.full_name ?? "Former member";
  const back = which === "internal" ? { href: "/team/internal/events", label: "Internal events" } : { href: "/team/events/big", label: "Big events" };
  const kind = event.audience === "members" ? `Internal event · ${EVENT_TYPE_LABELS[event.type]}` : EVENT_TYPE_LABELS[event.type];

  return (
    <>
      <Link href={back.href} className="mb-3 inline-flex items-center gap-1 text-sm font-medium text-gray-500 hover:text-esn">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" /> {back.label}
      </Link>
      <PageHeader
        title={event.title}
        description={`${kind} · ${formatDateTime(event.starts_at)}${event.ends_at ? ` – ${formatShortDate(event.ends_at)}` : ""}${event.location ? ` · ${event.location}` : ""}`}
      >
        <div className="flex flex-wrap items-center gap-2 self-center">
          {event.audience === "members" && (
            <Badge tone="purple">
              <Lock className="mr-1 inline h-3 w-3" aria-hidden="true" />
              Members only
            </Badge>
          )}
          {!canEdit && <Badge>Read-only</Badge>}
          {canEdit && ["draft", "scheduled"].includes(event.status) && <RemoveTrackEvent eventId={id} title={event.title} back={back.href} />}
          {canEdit && <RunAgain eventId={id} basePath={back.href} />}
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
