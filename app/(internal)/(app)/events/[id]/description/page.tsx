import type { Metadata } from "next";
import { loadEventForPage } from "@/lib/events";
import { coerceFields, renderDescription } from "@/lib/description/template";
import { prefillFromEvent } from "@/lib/description/prefill";
import { searchEntry, type SearchEntry } from "@/lib/description/search";
import { formatDate, formatDateTime, nowMs } from "@/lib/dates";
import { isBigType } from "@/lib/bigEvents";
import { hasRole } from "@/lib/roles";
import { EmptyState } from "@/components/ui";
import { Panel } from "@/components/Panel";
import { FileText } from "lucide-react";
import { RiskNotice } from "@/components/attendance/RiskNotice";
import { SeriesPicker } from "./SeriesPicker";
import { loadSeriesChoice } from "@/lib/playbook";
import { DescriptionEditor } from "./DescriptionEditor";
import { eventAddress, hasAddress } from "@/lib/address";
import { eventMeeting } from "@/lib/meeting";
import { loadSorting } from "@/lib/sortingLoad";
import { loadBudget, loadRooms } from "@/lib/eventPlanning";
import { isoToBerlinInput } from "@/lib/dates";

export const metadata: Metadata = { title: "Description" };

export default async function DescriptionPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ stage?: string }> }) {
  const { id } = await params;
  // A link can open a stage: the overview's "Change the pricing" opens Pricing (round 2026-12-20).
  const { stage } = await searchParams;
  const { event, supabase, viewer, isOc, isStaff, isTeam, descriptionDeadline } = await loadEventForPage(id);
  const isComms = hasRole(viewer.roles, "comms");
  const isEvents = hasRole(viewer.roles, "events");
  const bigEvent = isBigType(event.type);
  const canEdit = isOc || isEvents || isComms;

  const over = Date.parse(event.starts_at) <= nowMs() || event.status === "completed";
  const maySetSeries = (isStaff || isEvents) && !["cancelled", "draft", "dropped"].includes(event.status);
  const [{ data: description }, { data: workspace }] = await Promise.all([
    supabase.from("descriptions").select("*").eq("event_id", id).maybeSingle(),
    maySetSeries
      ? supabase.from("event_workspaces").select("folder_path, folder_url, series_id").eq("event_id", id).maybeSingle()
      : Promise.resolve({ data: null }),
  ]);
  // Existing folders without a series keep their original location. Helpers can make the first choice before the event.
  const series = maySetSeries && (!workspace?.folder_path || workspace.series_id) && (isOc || isEvents || !over || workspace?.series_id)
    ? await loadSeriesChoice(supabase, event, workspace?.series_id ?? null)
    : null;
  const seriesPanel = series && (
    <section className="rounded-2xl border border-gray-200 bg-white px-5 py-3" data-testid="event-series">
      <SeriesPicker
        key={id}
        eventId={id}
        choice={series}
        mayChange={(isOc || isEvents) && (!over || !workspace?.folder_url)}
        folder={!!workspace?.folder_url}
      />
    </section>
  );

  // Helpers and other members: read only.
  if (!canEdit) {
    const text = description?.published_text ?? null;
    const fields = description ? coerceFields(description.fields) : null;
    return (
      <div className="space-y-4">
        {seriesPanel}
        <Panel title="Description" icon={FileText} description={isStaff || isTeam ? "The OC writes it; Comms reviews and publishes it." : undefined} className="max-w-3xl">
          {isStaff || isTeam ? (
            fields ? (
              <div className="space-y-3">
                <div className="rounded-xl border border-gray-200 bg-gray-50 p-4 text-sm leading-relaxed break-words [&_a]:text-esn [&_a]:underline" dangerouslySetInnerHTML={{ __html: renderDescription(fields).html }} />
                {fields.riskNotice.trim() && <RiskNotice text={fields.riskNotice} />}
              </div>
            ) : (
              <EmptyState>The OC has not started the description yet.</EmptyState>
            )
          ) : text ? (
            <pre className="whitespace-pre-wrap font-sans text-sm">{text}</pre>
          ) : (
            <EmptyState>The description is not published yet.</EmptyState>
          )}
        </Panel>
      </div>
    );
  }

  const [{ data: reviews }, { data: published }, { categories, formats }, { count: runs }, { data: list }, { data: summary }] = await Promise.all([
    supabase.from("reviews").select("id, reviewer, decision, comment, created_at").eq("event_id", id).order("created_at", { ascending: false }),
    supabase
      .from("descriptions")
      .select("event_id, approved_fields, events(title, format_id)")
      .not("published_at", "is", null)
      .neq("event_id", id)
      .limit(500),
    series ?? loadSorting(supabase),
    // Earlier runs of the format that took place (round 2026-11-01).
    event.format_id
      ? supabase
          .from("events")
          .select("id", { count: "exact", head: true })
          .eq("format_id", event.format_id)
          .neq("id", id)
          .lte("starts_at", new Date(nowMs()).toISOString())
          .not("status", "in", "(dropped,cancelled)")
      : Promise.resolve({ count: 0 }),
    // A notice written on the attendance list before 2026-12-25, for an event without a description yet.
    supabase.from("attendance_lists").select("risk_notice").eq("event_id", id).maybeSingle(),
    supabase.rpc("event_summary", { event: id }),
  ]);
  // Finance's budget decision and the university rooms from HR (round 2026-12-19).
  const [budget, rooms, { data: seriesRow }] = await Promise.all([
    loadBudget(supabase, id),
    loadRooms(supabase, id),
    // The text the series keeps for new runs (2026-12-27).
    event.format_id ? supabase.from("event_series_texts").select("fields, updated_at").eq("format_id", event.format_id).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  const category = categories.find((c) => c.id === event.category_id);
  const format = formats.find((f) => f.id === event.format_id);
  const pool: SearchEntry[] = (published ?? []).map((p) => {
    const f = coerceFields(p.approved_fields);
    const ev = p.events as { title: string; format_id: string | null } | null;
    return searchEntry(p.event_id, ev?.title ?? f.title, f, ev?.format_id ?? null);
  });
  // The last published run of the same format: the first template offered (round 2026-11-01).
  const lastRun = event.format_id
    ? pool.filter((p) => p.formatId === event.format_id).sort((a, b) => (a.published.dateIso < b.published.dateIso ? 1 : -1))[0]
    : undefined;
  const templates = Object.fromEntries((published ?? []).map((p) => [p.event_id, coerceFields(p.approved_fields)]));
  // After "changes requested": the version Comms saw, to show what changed since (usability review #17).
  const lastReview = reviews?.[0];
  const { data: reviewed } =
    lastReview?.decision === "changes_requested"
      ? await supabase.from("description_versions").select("fields").eq("event_id", id).eq("kind", "submitted").lte("created_at", lastReview.created_at).order("id", { ascending: false }).limit(1).maybeSingle()
      : { data: null };
  // The deadline as a pill by the post's state (round 2026-12-20: no banner, and no next-step strip above the tabs any more).

  return (
    <div className="space-y-4">
      {seriesPanel}
      <DescriptionEditor
        eventId={id}
        deadline={descriptionDeadline ? { iso: descriptionDeadline, now: nowMs() } : null}
        viewer={{ name: viewer.name, email: viewer.email }}
        initial={{
          fields: description ? coerceFields(description.fields) : { ...prefillFromEvent(event, category?.esn_type), riskNotice: list?.risk_notice ?? "" },
          exists: !!description,
          version: description?.version ?? 0,
          status: description?.status ?? "draft",
          publishedAt: description?.published_at ? formatDateTime(description.published_at) : null,
          publishRequested: !!description?.publish_requested_at && (!description.published_at || description.publish_requested_at > description.published_at),
          approvedBy: description?.approved_by ?? null,
        }}
        can={{ submit: isOc || isEvents, review: isComms, hasSpace: !!event.chat_space_requested_at }}
        pool={pool}
        templates={templates}
        lastRun={lastRun ? { eventId: lastRun.eventId, format: format?.name ?? lastRun.published.title, date: lastRun.published.dateIso } : null}
        series={format ? { id: format.id, name: format.name, text: seriesRow ? coerceFields(seriesRow.fields) : null, updated: seriesRow ? formatDate(seriesRow.updated_at) : null, canSave: isEvents || isComms } : null}
        sorting={{ separateSeries: !!series, categoryId: event.category_id, formatId: event.format_id, runs: runs ?? 0, canEdit: isEvents, categories, formats }}
        reviews={(reviews ?? []).map((r) => ({ ...r, when: formatDateTime(r.created_at) }))}
        place={{ location: event.location ?? "", address: hasAddress(eventAddress(event)) ? eventAddress(event) : null, meeting: eventMeeting(event), canSaveEvent: isOc || isEvents }}
        budgetStatus={budget?.status ?? null}
        initialStage={stage}
        startsAt={event.starts_at}
        riskLocked={((summary as { signins?: number } | null)?.signins ?? 0) > 0}
        pricing={{
          budget,
          // A weekend trip or special event: the Events team may write the budget before it has an OC (round 2026-12-20).
          canEdit: (isOc || hasRole(viewer.roles, "board") || (bigEvent && isEvents)) && !["dropped", "cancelled", "completed"].includes(event.status),
          // Finance alone decides on money (round 2026-12-21); the Board reads along.
          canReview: hasRole(viewer.roles, "finance"),
          chatUrl: event.chat_space_url,
          capacity: event.capacity,
          big: bigEvent,
          trip: event.type === "weekend_trip",
        }}
        rooms={{
          list: rooms,
          canRequest: (isOc || hasRole(viewer.roles, "board")) && Date.parse(event.starts_at) > nowMs() && !["cancelled", "completed", "dropped"].includes(event.status),
          defaultStart: isoToBerlinInput(event.starts_at),
          defaultEnd: isoToBerlinInput(event.ends_at ?? new Date(Date.parse(event.starts_at) + 3 * 3600_000).toISOString()),
          defaultPeople: event.capacity,
        }}
        lastRequest={
          lastReview?.decision === "changes_requested"
            ? { reviewer: lastReview.reviewer, comment: lastReview.comment, when: formatDateTime(lastReview.created_at), fields: reviewed ? coerceFields(reviewed.fields) : null }
            : null
        }
      />
    </div>
  );
}
