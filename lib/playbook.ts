// The event's playbook (2026-12-21): what one run leaves for the next
// organisers – the materials and the prep work with its lead time, the
// debrief (written in the hand-in's report since 2026-12-21, later: run it
// again? what went well and wrong, what to do next time) – and what the app
// already knows about the run (event_playbook_facts()). The next run of the same format
// (or, without a format, the same name: formatKey()) shows the latest
// playbooks of its earlier runs and can take over their lists.
import { suggestAlbumType } from "@/lib/albumType";
import { seriesTitle } from "@/lib/folderName";
import { formatKey, formatName, type Category, type Format } from "@/lib/formats";
import { loadSorting } from "@/lib/sortingLoad";
import { berlinDate } from "@/lib/dates";
import { CAUSE, destinationOf, likelySeries, suggestSeriesCategory, type Series, type SeriesCategory, type WorkspaceFile } from "@/lib/workspace";
import type { Db } from "@/lib/supabase/session";

export type Verdict = "again" | "changes" | "not_again";

export const VERDICTS: { value: Verdict; label: string; short: string }[] = [
  { value: "again", label: "Yes, just like this", short: "Run it again" },
  { value: "changes", label: "Yes, with the changes below", short: "Again, with changes" },
  { value: "not_again", label: "No, not again", short: "Don't run it again" },
];

export interface Material {
  name: string;
  qty: string;
  note: string;
  ready: boolean;
}

export interface PrepStep {
  task: string;
  /** Days before the start; 0 = on the day. */
  lead_days: number;
  done: boolean;
}

export const NOTES_MAX = 2000;

/** The lists planned before the event, and the notes beside them (event_playbooks). */
export interface Playbook {
  materials: Material[];
  prep: PrepStep[];
  /** Free text, for what does not fit into the lists. */
  notes: string;
  copied_from: string | null;
  updated_at: string | null;
  updated_by: string | null;
}

/** The lessons for the next team: the report's debrief part (event_reports, event_debriefs()). */
export interface Debrief {
  verdict: Verdict | null;
  goals_reached: boolean;
  /** The report's "What went well?" – also the public outcome on ESN Activities. */
  went_well: string;
  /** The report's "What could be better?". */
  went_wrong: string;
  recommendations: string;
  helpers_recommended: number | null;
  contacts: string;
  money_note: string;
  updated_at: string | null;
  updated_by: string | null;
}

export interface PlaybookFacts {
  headcount: number | null;
  signed_in: number;
  capacity: number | null;
  price_cents: number | null;
  helpers_needed: number;
  ocs: number;
  helpers: number;
  dropped_out: number;
  feedback_count: number;
  rating: number | null;
  spent_cents: number;
  purchases: { vendor: string; what: string; cents: number; kind: string }[];
  description_published_at: string | null;
  report: { goals_reached: boolean; went_well: string; could_be_better: string } | null;
}

export interface EarlierRun {
  eventId: string;
  title: string;
  startsAt: string;
  playbook: Playbook;
  debrief: Debrief | null;
  facts: PlaybookFacts | null;
}

/** Lead-time choices for a prep step ("When should it start?"). */
export const LEAD_TIMES: { days: number; label: string }[] = [
  { days: 0, label: "On the day" },
  { days: 1, label: "1 day before" },
  { days: 2, label: "2 days before" },
  { days: 3, label: "3 days before" },
  { days: 7, label: "1 week before" },
  { days: 14, label: "2 weeks before" },
  { days: 21, label: "3 weeks before" },
  { days: 28, label: "4 weeks before" },
  { days: 42, label: "6 weeks before" },
  { days: 60, label: "2 months before" },
  { days: 90, label: "3 months before" },
];

export function leadLabel(days: number): string {
  const known = LEAD_TIMES.find((l) => l.days === days);
  if (known) return known.label;
  if (days % 7 === 0) return `${days / 7} weeks before`;
  return `${days} days before`;
}

export const EMPTY_PLAYBOOK: Playbook = {
  materials: [],
  prep: [],
  notes: "",
  copied_from: null,
  updated_at: null,
  updated_by: null,
};

const str = (v: unknown) => (typeof v === "string" ? v : "");

/** A stored row (or null) as a Playbook, tolerant of anything odd in the JSON lists. */
export function coercePlaybook(row: Record<string, unknown> | null | undefined): Playbook {
  if (!row) return { ...EMPTY_PLAYBOOK };
  const materials = Array.isArray(row.materials) ? row.materials : [];
  const prep = Array.isArray(row.prep) ? row.prep : [];
  return {
    materials: materials
      .filter((m): m is Record<string, unknown> => !!m && typeof m === "object")
      .map((m) => ({ name: str(m.name), qty: str(m.qty), note: str(m.note), ready: m.ready === true }))
      .filter((m) => m.name.trim()),
    prep: prep
      .filter((p): p is Record<string, unknown> => !!p && typeof p === "object")
      .map((p) => ({ task: str(p.task), lead_days: Math.max(0, Math.min(180, Number(p.lead_days) || 0)), done: p.done === true }))
      .filter((p) => p.task.trim()),
    notes: str(row.notes).trim(),
    copied_from: typeof row.copied_from === "string" ? row.copied_from : null,
    updated_at: typeof row.updated_at === "string" ? row.updated_at : null,
    updated_by: typeof row.updated_by === "string" ? row.updated_by : null,
  };
}

/** A report row (event_reports or event_debriefs()) as the debrief, or null without one. */
export function coerceDebrief(row: Record<string, unknown> | null | undefined): Debrief | null {
  if (!row) return null;
  return {
    verdict: VERDICTS.some((v) => v.value === row.verdict) ? (row.verdict as Verdict) : null,
    goals_reached: row.goals_reached !== false,
    went_well: str(row.went_well),
    went_wrong: str(row.could_be_better),
    recommendations: str(row.recommendations),
    helpers_recommended: typeof row.helpers_recommended === "number" ? row.helpers_recommended : null,
    contacts: str(row.contacts),
    money_note: str(row.money_note),
    updated_at: typeof row.updated_at === "string" ? row.updated_at : null,
    updated_by: typeof row.updated_by === "string" ? row.updated_by : null,
  };
}

/** Whether the lists or the notes hold anything. */
export function hasContent(p: Playbook): boolean {
  return hasLists(p) || !!p.notes;
}

const hasLists = (p: Playbook) => p.materials.length > 0 || p.prep.length > 0;

/** Whether a run left anything for the next team: lessons, lists or notes. */
export function hasLessons(run: Pick<EarlierRun, "playbook" | "debrief">): boolean {
  return !!run.debrief || hasContent(run.playbook);
}

/** The day a prep step is due for an event starting at `startsAt`: "2026-12-01" in Berlin. */
export function prepDueDate(startsAt: string, leadDays: number): string {
  const day = berlinDate(startsAt);
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - leadDays);
  return d.toISOString().slice(0, 10);
}

export type PrepState = "done" | "late" | "now" | "later";

/** Done, late (its day has passed), now (due within 3 days) or later. `today` is a Berlin date. */
export function prepState(step: PrepStep, startsAt: string, today: string): PrepState {
  if (step.done) return "done";
  const due = prepDueDate(startsAt, step.lead_days);
  if (due < today) return "late";
  const soon = new Date(`${today}T12:00:00Z`);
  soon.setUTCDate(soon.getUTCDate() + 3);
  return due <= soon.toISOString().slice(0, 10) ? "now" : "later";
}

/**
 * The lists taken over from an earlier run: the same materials and steps,
 * nothing ticked – they are this run's checklist now.
 */
export function carryOver(from: Playbook): Pick<Playbook, "materials" | "prep"> {
  return {
    materials: from.materials.map((m) => ({ ...m, ready: false })),
    prep: from.prep.map((p) => ({ ...p, done: false })),
  };
}

/** Purchases of the run not on the materials list yet, as suggestions ("Name tags · Müller"). */
export function materialSuggestions(purchases: PlaybookFacts["purchases"], materials: readonly Material[]): { name: string; note: string }[] {
  const have = new Set(materials.map((m) => m.name.trim().toLowerCase()));
  const seen = new Set<string>();
  const out: { name: string; note: string }[] = [];
  // Allowances and tickets are not materials.
  for (const p of purchases.filter((p) => !["food_allowance", "travel_accommodation", "ticket"].includes(p.kind))) {
    const name = (p.what.trim() || p.vendor.trim()).slice(0, 200);
    const key = name.toLowerCase();
    if (!name || have.has(key) || seen.has(key)) continue;
    seen.add(key);
    out.push({ name, note: p.what.trim() ? `bought at ${p.vendor.trim()}`.slice(0, 300) : "" });
  }
  return out;
}

/** Whether the app knows anything about the run (imported history has no team, list or receipts). */
export function hasFacts(f: PlaybookFacts): boolean {
  return f.headcount !== null || f.signed_in > 0 || f.ocs + f.helpers > 0 || f.purchases.length > 0 || f.feedback_count > 0;
}

/** Days between the description going out and the event, or null. */
export function announcedDaysBefore(facts: Pick<PlaybookFacts, "description_published_at">, startsAt: string): number | null {
  if (!facts.description_published_at) return null;
  // Imported history was "published" when it was imported, after the event: no lead time to tell.
  const days = Math.round((Date.parse(startsAt) - Date.parse(facts.description_published_at)) / 86_400_000);
  return days >= 0 ? days : null;
}

export async function loadFacts(supabase: Db, eventId: string): Promise<PlaybookFacts | null> {
  const { data, error } = await supabase.rpc("event_playbook_facts", { event: eventId });
  if (error) return null;
  return data as unknown as PlaybookFacts;
}

/** Earlier runs of the event, newest first: its format's, or – without a format – the same name's (formatKey). */
async function earlierRunsOf(supabase: Db, event: { id: string; title: string; starts_at: string; format_id: string | null }) {
  const base = supabase.from("events").select("id, title, type, audience, starts_at, ends_at").neq("id", event.id).lt("starts_at", event.starts_at).neq("status", "dropped").order("starts_at", { ascending: false });
  const { data: candidates } = event.format_id ? await base.eq("format_id", event.format_id).limit(200) : await base.is("format_id", null).limit(2000);
  const key = formatKey(event.title);
  return (candidates ?? []).filter((e) => event.format_id || formatKey(e.title) === key);
}

/** Past events of the same name that are in no series yet (imported ones): they join the one the event gets. */
export async function unsortedRuns(supabase: Db, event: { id: string; title: string; type: string; audience: string; starts_at: string; ends_at: string | null }): Promise<string[]> {
  const runs = await earlierRunsOf(supabase, { ...event, format_id: null });
  // A hike to a place is not the weekend there, though both names boil down to it.
  const placeOf = (e: { title: string; type: string; audience: string; starts_at: string; ends_at: string | null }) => suggestSeriesCategory({ title: e.title, type: e.type, audience: e.audience, startsAt: e.starts_at, endsAt: e.ends_at, category: null });
  const wanted = placeOf(event);
  return runs.flatMap((e) => (wanted === placeOf(e) ? [e.id] : [])).slice(0, 200);
}

/** What the team chooses from when it says which series the event is a run of, and so where its workspace lies (2026-12-27). */
export interface SeriesChoice {
  /** Where the workspace lies, or will. */
  place: Series | null;
  /** The event's series, null: none said, or it happens once. */
  seriesId: string | null;
  suggestedId: string | null;
  /** The event's series has runs in different places (Berlin, Hamburg …): nothing is filled in, somebody has to pick. */
  unsure: boolean;
  /** Where in Drive a new one probably belongs. */
  category: SeriesCategory;
  /** For a new one. */
  name: string;
  formats: Format[];
  categories: Category[];
}

export async function loadSeriesChoice(
  supabase: Db,
  event: { id: string; title: string; type: string; audience: string; starts_at: string; ends_at: string | null; category_id: string | null; format_id: string | null },
  placeId: string | null
): Promise<SeriesChoice> {
  const [{ categories, formats }, { data: place }, { data: runs }] = await Promise.all([
    loadSorting(supabase),
    placeId ? supabase.from("drive_series").select("id, category, name").eq("id", placeId).maybeSingle() : Promise.resolve({ data: null }),
    // Where its other runs were put.
    event.format_id
      ? supabase.from("event_workspaces").select("series_id, events!event_workspaces_event_id_fkey!inner(format_id)").eq("events.format_id", event.format_id).neq("event_id", event.id).not("series_id", "is", null).limit(1000)
      : Promise.resolve({ data: null }),
  ]);
  const own = formats.find((f) => f.id === event.format_id) ?? null;
  const input = { title: event.title, type: event.type, audience: event.audience, startsAt: event.starts_at, endsAt: event.ends_at, category: categories.find((c) => c.id === event.category_id)?.name ?? null };
  const likely = suggestSeriesCategory(input);
  const name = (seriesTitle(formatName(destinationOf(event.title))) ?? "").slice(0, 80).trim();
  // The event's own name says more than a series that covers many ("Weekend trip": Berlin and Hamburg).
  const named = likelySeries([event.title, destinationOf(event.title)], likely, formats.filter((f) => f.active).map((f) => ({ id: f.id, name: f.name, category: f.place?.category ?? likely })));
  const unsure = !named && !!own && !own.place && new Set((runs ?? []).map((r) => r.series_id)).size > 1;
  return {
    place: place ?? null,
    seriesId: own?.id ?? null,
    suggestedId: own?.place ? own.id : (named?.id ?? (unsure ? null : (own?.id ?? null))),
    unsure,
    category: likely,
    // Causes say so in Drive, as the reviewed ones there: "Blood Donation (Social Impact)".
    name: name && suggestAlbumType({ ...input, place: likely }) === "Social Impact" ? name + CAUSE : name,
    formats,
    categories,
  };
}

/** The stored file list, tolerant of anything odd. */
export function coerceFiles(raw: unknown): WorkspaceFile[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((f): f is Record<string, unknown> => !!f && typeof f === "object" && typeof f.id === "string" && typeof f.name === "string")
    .map((f) => ({ id: f.id as string, name: f.name as string, mime_type: str(f.mime_type), url: str(f.url), folder: f.folder === true, app: f.app === true, modified_at: typeof f.modified_at === "string" ? f.modified_at : null }));
}

/**
 * The earlier runs of an event that left lessons, lists or notes, newest first (at most
 * `limit`, and the last one with lists and the last with notes): runs of its format, or – without a format – events of the same
 * name (formatKey). Only runs the viewer may read (RLS).
 */
export async function loadEarlierRuns(
  supabase: Db,
  event: { id: string; title: string; starts_at: string; format_id: string | null },
  limit = 3,
  withFacts = true
): Promise<EarlierRun[]> {
  const runs = await earlierRunsOf(supabase, event);
  if (!runs.length) return [];
  const ids = runs.map((r) => r.id).slice(0, 200);
  const [{ data: rows }, { data: debriefs }] = await Promise.all([
    supabase.from("event_playbooks").select("*").in("event_id", ids),
    supabase.rpc("event_debriefs", { events: ids }),
  ]);
  const lists = new Map((rows ?? []).map((r) => [r.event_id, coercePlaybook(r as unknown as Record<string, unknown>)]));
  const lessons = new Map((debriefs ?? []).map((d) => [d.event_id, coerceDebrief(d as unknown as Record<string, unknown>)]));
  const left = runs
    .map((r) => ({ eventId: r.id, title: r.title, startsAt: r.starts_at, playbook: lists.get(r.id) ?? { ...EMPTY_PLAYBOOK }, debrief: lessons.get(r.id) ?? null }))
    .filter(hasLessons);
  // The newest ones, and – where these have none – the last run with lists and the last with notes: a team that wrote nothing breaks no chain.
  const further = [left.find((r) => hasLists(r.playbook)), left.find((r) => r.playbook.notes)];
  const chosen = left.filter((r, i) => i < limit || further.includes(r));
  return Promise.all(chosen.map(async (r) => ({ ...r, facts: withFacts ? await loadFacts(supabase, r.eventId) : null })));
}

/** The latest earlier run that has lists to take over. */
export function listSource(runs: readonly EarlierRun[]): EarlierRun | null {
  return runs.find((r) => hasLists(r.playbook)) ?? null;
}

/** The latest earlier run that has notes to take over: not always the one with the lists. */
export function notesSource(runs: readonly EarlierRun[]): EarlierRun | null {
  return runs.find((r) => r.playbook.notes) ?? null;
}
