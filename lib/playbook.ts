// The event's playbook (2026-12-21): what one run leaves for the next
// organisers – what went well and wrong, what to do next time, the materials
// and the prep work with its lead time – and what the app already knows
// about the run (event_playbook_facts()). The next run of the same format
// (or, without a format, the same name: formatKey()) shows the latest
// playbooks of its earlier runs and can take over their lists.
import { formatKey } from "@/lib/formats";
import { berlinDate } from "@/lib/dates";
import { copyable, type WorkspaceFile } from "@/lib/workspace";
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

export interface Playbook {
  verdict: Verdict | null;
  went_well: string;
  went_wrong: string;
  recommendations: string;
  materials: Material[];
  prep: PrepStep[];
  helpers_recommended: number | null;
  contacts: string;
  money_note: string;
  copied_from: string | null;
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
  verdict: null,
  went_well: "",
  went_wrong: "",
  recommendations: "",
  materials: [],
  prep: [],
  helpers_recommended: null,
  contacts: "",
  money_note: "",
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
  const verdict = VERDICTS.some((v) => v.value === row.verdict) ? (row.verdict as Verdict) : null;
  return {
    verdict,
    went_well: str(row.went_well),
    went_wrong: str(row.went_wrong),
    recommendations: str(row.recommendations),
    materials: materials
      .filter((m): m is Record<string, unknown> => !!m && typeof m === "object")
      .map((m) => ({ name: str(m.name), qty: str(m.qty), note: str(m.note), ready: m.ready === true }))
      .filter((m) => m.name.trim()),
    prep: prep
      .filter((p): p is Record<string, unknown> => !!p && typeof p === "object")
      .map((p) => ({ task: str(p.task), lead_days: Math.max(0, Math.min(180, Number(p.lead_days) || 0)), done: p.done === true }))
      .filter((p) => p.task.trim()),
    helpers_recommended: typeof row.helpers_recommended === "number" ? row.helpers_recommended : null,
    contacts: str(row.contacts),
    money_note: str(row.money_note),
    copied_from: typeof row.copied_from === "string" ? row.copied_from : null,
    updated_at: typeof row.updated_at === "string" ? row.updated_at : null,
    updated_by: typeof row.updated_by === "string" ? row.updated_by : null,
  };
}

/** Whether the debrief part (after the event) has been written, not only the lists. */
export function hasDebrief(p: Playbook): boolean {
  return !!(p.verdict || p.went_well.trim() || p.went_wrong.trim() || p.recommendations.trim());
}

/** Whether there is anything at all in it. */
export function hasContent(p: Playbook): boolean {
  return hasDebrief(p) || p.materials.length > 0 || p.prep.length > 0 || !!p.contacts.trim() || !!p.money_note.trim() || p.helpers_recommended !== null;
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
  const base = supabase.from("events").select("id, title, starts_at").neq("id", event.id).lt("starts_at", event.starts_at).neq("status", "dropped").order("starts_at", { ascending: false });
  const { data: candidates } = event.format_id ? await base.eq("format_id", event.format_id).limit(200) : await base.is("format_id", null).limit(2000);
  const key = formatKey(event.title);
  return (candidates ?? []).filter((e) => event.format_id || formatKey(e.title) === key);
}

export interface EarlierWorkspace {
  eventId: string;
  title: string;
  startsAt: string;
  folderUrl: string;
  files: WorkspaceFile[];
}

/** The latest earlier run whose Drive workspace holds the team's own material (to copy into this run's). */
export async function loadEarlierWorkspace(supabase: Db, event: { id: string; title: string; starts_at: string; format_id: string | null }): Promise<EarlierWorkspace | null> {
  const runs = await earlierRunsOf(supabase, event);
  if (!runs.length) return null;
  const { data } = await supabase.from("event_workspaces").select("event_id, folder_url, files").in("event_id", runs.map((r) => r.id).slice(0, 200));
  const byId = new Map((data ?? []).map((w) => [w.event_id, w]));
  for (const r of runs) {
    const w = byId.get(r.id);
    const files = copyable(coerceFiles(w?.files));
    if (w?.folder_url && files.length) return { eventId: r.id, title: r.title, startsAt: r.starts_at, folderUrl: w.folder_url, files };
  }
  return null;
}

/** The stored file list, tolerant of anything odd. */
export function coerceFiles(raw: unknown): WorkspaceFile[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((f): f is Record<string, unknown> => !!f && typeof f === "object" && typeof f.id === "string" && typeof f.name === "string")
    .map((f) => ({ id: f.id as string, name: f.name as string, mime_type: str(f.mime_type), url: str(f.url), folder: f.folder === true, app: f.app === true, modified_at: typeof f.modified_at === "string" ? f.modified_at : null }));
}

/**
 * The earlier runs of an event that left a playbook, newest first (at most
 * `limit`): runs of its format, or – without a format – events of the same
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
  const { data: rows } = await supabase.from("event_playbooks").select("*").in("event_id", runs.map((r) => r.id).slice(0, 200));
  const byId = new Map((rows ?? []).map((r) => [r.event_id, coercePlaybook(r as unknown as Record<string, unknown>)]));
  const withPlaybook = runs.filter((r) => byId.has(r.id) && hasContent(byId.get(r.id)!)).slice(0, limit);
  return Promise.all(
    withPlaybook.map(async (r) => ({ eventId: r.id, title: r.title, startsAt: r.starts_at, playbook: byId.get(r.id)!, facts: withFacts ? await loadFacts(supabase, r.id) : null }))
  );
}

/** The latest earlier run that has lists to take over. */
export function listSource(runs: readonly EarlierRun[]): EarlierRun | null {
  return runs.find((r) => r.playbook.materials.length > 0 || r.playbook.prep.length > 0) ?? null;
}
