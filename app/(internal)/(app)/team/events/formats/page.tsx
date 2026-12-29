import type { Metadata } from "next";
import Link from "@/components/Link";
import { requirePageRole } from "@/lib/access";
import { createSessionClient } from "@/lib/supabase/session";
import { hasRole, isExecutive, readsEveryTeam } from "@/lib/roles";
import { loadSorting } from "@/lib/sortingLoad";
import { formatStats } from "@/lib/formats";
import { nowMs } from "@/lib/dates";
import { PageHeader, buttonVariants } from "@/components/ui";
import { CommsTabs } from "@/components/CommsTabs";
import { SortingTabs } from "./SortingTabs";
import { CategoriesCard } from "./CategoriesCard";
import { SeriesList } from "./SeriesList";

export const metadata: Metadata = { title: "Categories and series" };

// Categories and series (round 2026-11-01): the Events team keeps both lists,
// executives read. Every event has its series from the start, so there is
// nothing to sort here (the tab for it went 2026-12-29).
export default async function FormatsPage({ searchParams }: { searchParams: Promise<{ tab?: string | string[] }> }) {
  const wanted = (await searchParams).tab;
  const asked = wanted === "categories" ? wanted : "series";
  const viewer = await requirePageRole(["events", "comms"], { boardMayRead: true, page: "Events team" });
  const canEdit = hasRole(viewer.roles, "events");
  // Comms keeps the texts (2026-12-27); the series themselves and the categories are the Events team's.
  const isComms = hasRole(viewer.roles, "comms");
  const onlyTexts = isComms && !canEdit && !readsEveryTeam(viewer.roles);
  const tab = onlyTexts ? "series" : asked;
  const supabase = await createSessionClient();
  const [{ categories, formats }, { data: rows }, { data: past }, { data: renames }, { data: texts }] = await Promise.all([
    loadSorting(supabase),
    supabase
      .from("events")
      .select("id, title, starts_at, category_id, format_id")
      .not("status", "in", "(dropped,cancelled)")
      .order("starts_at", { ascending: false })
      .limit(5000),
    // Headcounts of the events that happened (list, else the report).
    supabase.rpc("inspiration_events"),
    // Albums that get another name with another type.
    supabase.rpc("album_rename_counts"),
    // The description texts the series keep for new runs (2026-12-27).
    supabase.from("event_series_texts").select("format_id, updated_at"),
  ]);

  const headcount = new Map((past ?? []).map((p) => [p.event_id, p.headcount]));
  const events = (rows ?? []).map((e) => ({ ...e, headcount: headcount.get(e.id) ?? null }));
  const runsOf = new Map<string, typeof events>();
  for (const e of events) if (e.format_id) runsOf.set(e.format_id, [...(runsOf.get(e.format_id) ?? []), e]);
  const perCategory = new Map<string, number>();
  for (const e of events) if (e.category_id) perCategory.set(e.category_id, (perCategory.get(e.category_id) ?? 0) + 1);
  const withText = new Set((texts ?? []).map((t) => t.format_id));
  // The texts themselves follow after the page (/api/series-texts), again after one changed.
  const textsVersion = `${withText.size}-${(texts ?? []).reduce((last, t) => (t.updated_at > last ? t.updated_at : last), "")}`;
  const now = nowMs();

  return (
    <>
      <PageHeader
        title={onlyTexts ? "Comms" : "Categories and series"}
        description="Every event belongs to a series, such as Karaoke or a trip to Salzburg. It keeps the text, the usual details and the past events for the next organisers."
      >
        {!onlyTexts && (
          <Link href="/team/events" className={buttonVariants({ variant: "outline" })}>
            Events team
          </Link>
        )}
      </PageHeader>
      {onlyTexts ? <CommsTabs current="series" month={null} executive={isExecutive(viewer.roles)} /> : <SortingTabs current={tab} />}
      <div className={onlyTexts ? undefined : "mt-6"}>
        {tab === "series" && (
        <SeriesList
          canEdit={canEdit}
          canEditText={canEdit || isComms}
          textsVersion={textsVersion}
          categories={categories}
          formats={formats.map((f) => {
            const runs = runsOf.get(f.id) ?? [];
            const done = runs.filter((r) => Date.parse(r.starts_at) <= now);
            return { ...f, hasText: withText.has(f.id), albums: renames?.find((r) => r.format_id === f.id)?.albums ?? 0, stats: formatStats(done), runs: runs.map((r) => ({ id: r.id, title: r.title, startsAt: r.starts_at, headcount: r.headcount, ahead: Date.parse(r.starts_at) > now })) };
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
