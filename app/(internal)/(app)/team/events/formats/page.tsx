import type { Metadata } from "next";
import Link from "next/link";
import { requirePageRole } from "@/lib/access";
import { createSessionClient } from "@/lib/supabase/session";
import { hasRole, isExecutive, readsEveryTeam } from "@/lib/roles";
import { loadSorting } from "@/lib/sortingLoad";
import { formatStats, unsortedGroups, type SortableEvent } from "@/lib/formats";
import { coerceFields } from "@/lib/description/template";
import { nowMs } from "@/lib/dates";
import { PageHeader, buttonVariants } from "@/components/ui";
import { CommsTabs } from "@/components/CommsTabs";
import { SortingTabs } from "./SortingTabs";
import { CategoriesCard, SortCard } from "./FormatsClient";
import { SeriesList } from "./SeriesList";

export const metadata: Metadata = { title: "Categories and series" };

// Categories and series (round 2026-11-01): the Events team sorts events
// into categories and series (recurring events) – past ones from the bot
// archive in bulk, with suggestions from the keywords and the names – and
// keeps both lists. Executives read.
// Three tabs since 2026-12-27: the list of series had grown past 130.
export default async function FormatsPage({ searchParams }: { searchParams: Promise<{ tab?: string | string[] }> }) {
  const wanted = (await searchParams).tab;
  const asked = wanted === "sort" || wanted === "categories" ? wanted : "series";
  const viewer = await requirePageRole(["events", "comms"], { boardMayRead: true, page: "Events team" });
  const canEdit = hasRole(viewer.roles, "events");
  // Comms keeps the texts (2026-12-27); the series themselves, sorting and categories are the Events team's.
  const isComms = hasRole(viewer.roles, "comms");
  const onlyTexts = isComms && !canEdit && !readsEveryTeam(viewer.roles);
  const tab = onlyTexts ? "series" : asked;
  const supabase = await createSessionClient();
  const [{ categories, formats }, { data: rows }, { data: past }, { data: renames }, { data: texts }] = await Promise.all([
    loadSorting(supabase),
    supabase
      .from("events")
      .select("id, title, starts_at, type, location, category_id, format_id, helpers_needed, descriptions(hook:approved_fields->>hook, intro:approved_fields->>intro)")
      .not("status", "in", "(dropped,cancelled)")
      .order("starts_at", { ascending: false })
      .limit(5000),
    // Headcounts of the events that happened (list, else the report).
    supabase.rpc("inspiration_events"),
    // Albums that get another name with another type.
    supabase.rpc("album_rename_counts"),
    // The description texts the series keep for new runs (2026-12-27).
    supabase.from("event_series_texts").select("format_id, fields"),
  ]);

  const headcount = new Map((past ?? []).map((p) => [p.event_id, p.headcount]));
  const events = (rows ?? []).map((e) => {
    const d = e.descriptions as { hook: string | null; intro: string | null } | null;
    return { ...e, hook: d?.hook ?? "", intro: d?.intro ?? "", headcount: headcount.get(e.id) ?? null };
  });
  const groups = unsortedGroups<SortableEvent & { helpers_needed: number }>(events, formats, categories);
  const runsOf = new Map<string, typeof events>();
  for (const e of events) if (e.format_id) runsOf.set(e.format_id, [...(runsOf.get(e.format_id) ?? []), e]);
  const perCategory = new Map<string, number>();
  for (const e of events) if (e.category_id) perCategory.set(e.category_id, (perCategory.get(e.category_id) ?? 0) + 1);
  const textOf = new Map((texts ?? []).map((t) => [t.format_id, coerceFields(t.fields)]));
  const now = nowMs();

  // What waits: no category yet, or ran more than once without a series. A one-off with a category is done.
  const waiting = groups.filter((g) => g.events.some((e) => !e.category_id) || g.events.length > 1 || g.formatId).length;

  return (
    <>
      <PageHeader
        title={onlyTexts ? "Comms" : "Categories and series"}
        description="A series is an event that comes back, such as Karaoke or a trip to Salzburg. It keeps the text, the usual details and the past runs for the next organisers."
      >
        {!onlyTexts && (
          <Link href="/team/events" className={buttonVariants({ variant: "outline" })}>
            Events team
          </Link>
        )}
      </PageHeader>
      {onlyTexts ? <CommsTabs current="series" month={null} executive={isExecutive(viewer.roles)} /> : <SortingTabs current={tab} waiting={waiting} />}
      <div className={onlyTexts ? undefined : "mt-6"}>
        {tab === "sort" && (
        <SortCard
          canEdit={canEdit}
          categories={categories}
          formats={formats}
          groups={groups.map((g) => ({
            key: g.key,
            name: g.name,
            categoryId: g.categoryId,
            formatId: g.formatId,
            uncategorized: g.events.filter((e) => !e.category_id).length,
            type: g.events[0].type,
            helpers: g.events[0].helpers_needed,
            location: g.events.find((e) => e.location)?.location ?? null,
            events: g.events.map((e) => ({ id: e.id, title: e.title, startsAt: e.starts_at })),
          }))}
        />
        )}
        {tab === "series" && (
        <SeriesList
          canEdit={canEdit}
          canEditText={canEdit || isComms}
          categories={categories}
          formats={formats.map((f) => {
            const runs = runsOf.get(f.id) ?? [];
            const done = runs.filter((r) => Date.parse(r.starts_at) <= now);
            return { ...f, text: textOf.get(f.id) ?? null, albums: renames?.find((r) => r.format_id === f.id)?.albums ?? 0, stats: formatStats(done), runs: runs.map((r) => ({ id: r.id, title: r.title, startsAt: r.starts_at, headcount: r.headcount, ahead: Date.parse(r.starts_at) > now })) };
          })}
        />
        )}
        {tab === "categories" && (
        <CategoriesCard canEdit={canEdit} categories={categories.map((c) => ({ ...c, events: perCategory.get(c.id) ?? 0 }))} />
        )}
      </div>
    </>
  );
}
