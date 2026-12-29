// Demo playbooks (2026-12-21): the last past run of every format that runs
// again soon leaves notes for the next team, so the Playbook tab of the
// upcoming run shows what it is for. Content by the format's name; a generic
// one otherwise.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { DbDriveClient, FAKE_WORKSPACES_ROOT } from "@/lib/google/fakes";
import { berlinDate } from "@/lib/dates";
import { flatName, seriesTitle } from "@/lib/folderName";
import { editionName, suggestSeriesCategory } from "@/lib/workspace";

type Insert = Database["public"]["Tables"]["event_playbooks"]["Insert"];
type ReportUpdate = Database["public"]["Tables"]["event_reports"]["Update"];
/** A run's notes: the lists go to its playbook, the debrief to its event report (one step of the hand-in since 2026-12-21, later). */
type Notes = Pick<Insert, "materials" | "prep"> & {
  verdict: "again" | "changes" | "not_again";
  went_well: string;
  went_wrong: string;
  recommendations: string;
  helpers_recommended: number | null;
  contacts: string;
  money_note: string;
  /** The Playbook's free text. */
  notes?: string;
};

/** The team's own material in the run's Drive workspace (fake Drive): file name and type. */
type Material = [string, string];
const DOC = "application/vnd.google-apps.document";
const SHEET = "application/vnd.google-apps.spreadsheet";
const MATERIAL: { match: RegExp; files: Material[] }[] = [
  { match: /board game/i, files: [["Game list with player counts", SHEET], ["Werewolf rules cheat sheet.pdf", "application/pdf"], ["Table plan.png", "image/png"]] },
  { match: /skating/i, files: [["Meeting point photo.jpg", "image/jpeg"], ["Group ticket confirmation.pdf", "application/pdf"]] },
  { match: /christmas market/i, files: [["Route through the markets", DOC], ["Route map.png", "image/png"], ["Stories for each stop", DOC]] },
];

const NOTES: { match: RegExp; notes: Notes }[] = [
  {
    match: /board game/i,
    notes: {
      notes: "The café closes the back room at 23:00, so start packing at 22:30. The light switch for the back room is behind the bar.\nThe games box is heavy: two people, or take the trolley from the office.",
      verdict: "changes",
      went_well: "Great mix of people – lots of newcomers stayed until the end. Werewolf with 14 players was the highlight.",
      went_wrong: "We ran out of tables by 20:30 and people stood around. Two games were missing pieces. Nobody explained the rules of the bigger games, so they stayed in the box.",
      recommendations: "Reserve the back room (not only the 6 tables) when you book. Check every game the day before. Put one helper on 'rules explainer' duty and start with quick party games before the long ones.",
      materials: [
        { name: "Board games box from the office", qty: "1", note: "check pieces the day before", ready: false },
        { name: "Werewolf cards", qty: "2", note: "", ready: false },
        { name: "Name tags", qty: "40", note: "office cupboard", ready: false },
        { name: "Markers", qty: "5", note: "", ready: false },
        { name: "ESN flag", qty: "1", note: "", ready: false },
      ],
      prep: [
        { task: "Reserve the back room at the café (call, not email)", lead_days: 21, done: false },
        { task: "Ask members to bring their own games in the Chat space", lead_days: 7, done: false },
        { task: "Check every game for missing pieces", lead_days: 1, done: false },
        { task: "Pick up the games box from the office", lead_days: 1, done: false },
      ],
      helpers_recommended: 3,
      contacts: "Café Gaming Corner – ask for Tobi (events), book by phone: 089 1234567. They hold the back room for us free if we book 3 weeks ahead.",
      money_note: "Free entry worked well. The café gives 10% on drinks with the ESNcard – mention it in the description.",
    },
  },
  {
    match: /skating/i,
    notes: {
      verdict: "again",
      went_well: "Group ticket at the desk was quick; everyone got skates in 15 minutes. Mulled wine afterwards kept the group together.",
      went_wrong: "Meeting point at the U-Bahn exit was confusing – two people waited at the wrong exit. Skate rental queue was long for sizes 42–44.",
      recommendations: "Meet at the stadium entrance, not the U-Bahn. Collect shoe sizes in the sign-up so the rental can prepare. Send the meeting-point photo in the WhatsApp group the day before.",
      materials: [
        { name: "Cash box with change", qty: "1", note: "ask Finance", ready: false },
        { name: "Attendance list QR printout", qty: "2", note: "", ready: false },
        { name: "First-aid kit", qty: "1", note: "office", ready: false },
      ],
      prep: [
        { task: "Ask the stadium for the group price (from 15 people)", lead_days: 14, done: false },
        { task: "Ask for a cash box", lead_days: 7, done: false },
        { task: "Post a photo of the meeting point in the group", lead_days: 1, done: false },
      ],
      helpers_recommended: 2,
      contacts: "Prinzregentenstadion group desk: gruppen@stadion.example – answer within 2 days.",
      money_note: "Group price € 4.50 instead of € 6 from 15 people; skates € 3.50 extra.",
    },
  },
  {
    match: /christmas market/i,
    notes: {
      verdict: "changes",
      went_well: "The route through four markets worked; the guide's stories were loved.",
      went_wrong: "Group of 45 was too big to hear the guide. We lost 6 people at the second market.",
      recommendations: "Cap at 30 people or split into two groups with a helper each. Agree on a fixed regroup spot at every market.",
      materials: [
        { name: "ESN flag on a stick", qty: "2", note: "one per group", ready: false },
        { name: "Portable speaker", qty: "1", note: "for the guide", ready: false },
      ],
      prep: [
        { task: "Book a guide (they are busy in December)", lead_days: 42, done: false },
        { task: "Plan the route and regroup spots", lead_days: 7, done: false },
      ],
      helpers_recommended: 3,
      contacts: "",
      money_note: "",
    },
  },
];

const GENERIC: Notes = {
  verdict: "again",
  went_well: "Good turnout and a relaxed mood.",
  went_wrong: "The sign-up opened late, so half the places filled on the last day.",
  recommendations: "Get the description in early and post a reminder two days before.",
  materials: [{ name: "Name tags", qty: "30", note: "office cupboard", ready: false }],
  prep: [{ task: "Confirm the venue", lead_days: 14, done: false }],
  helpers_recommended: null,
  contacts: "",
  money_note: "",
};

/** One playbook on the last past run (the planned events or the imported history) of every format with an upcoming run. Returns how many. */
export async function seedPlaybooks(db: SupabaseClient<Database>, opts: { now: number; workspacesRoot?: string; authorOf: (eventId: string) => string | null }): Promise<number> {
  const { data: events, error } = await db.from("events").select("id, title, type, audience, source, starts_at, ends_at, format_id, status, event_formats(name), event_categories(name)").not("format_id", "is", null).limit(5000);
  if (error) throw new Error(`playbook events: ${error.message}`);
  const byFormat = new Map<string, typeof events>();
  for (const e of events ?? []) byFormat.set(e.format_id!, [...(byFormat.get(e.format_id!) ?? []), e]);
  const rows: Insert[] = [];
  const debriefs: { eventId: string; by: string | null; at: string; notes: Notes }[] = [];
  for (const list of byFormat.values()) {
    const done = list.filter((e) => Date.parse(e.starts_at) < opts.now && !["dropped", "cancelled"].includes(e.status)).sort((a, b) => (a.starts_at < b.starts_at ? 1 : -1));
    const coming = list.some((e) => Date.parse(e.starts_at) > opts.now);
    if (!done.length || !coming) continue;
    const last = done[0]!;
    const notes = NOTES.find((n) => n.match.test(last.title))?.notes ?? GENERIC;
    const by = opts.authorOf(last.id);
    const at = new Date(Math.min(opts.now - 3_600_000, Date.parse(last.starts_at) + 2 * 86_400_000)).toISOString();
    rows.push({ materials: notes.materials, prep: notes.prep, notes: notes.notes ?? "", event_id: last.id, created_by: by, updated_by: by, created_at: at, updated_at: at });
    debriefs.push({ eventId: last.id, by, at, notes });
  }
  // Every series (table event_formats) has its place in the workspace drive; its planned events belong there.
  const seriesOf = new Map<string, { id: string; category: string; name: string }>();
  for (const [format, list] of byFormat) {
    const planned = list.filter((e) => e.source === "platform");
    const e = planned[0];
    if (!e) continue;
    const category = suggestSeriesCategory({ title: e.title, type: e.type, audience: e.audience, startsAt: e.starts_at, endsAt: e.ends_at, category: (e.event_categories as { name: string } | null)?.name ?? null });
    const raw = ((e.event_formats as { name: string } | null)?.name ?? e.title);
    const name = (seriesTitle(raw) ?? flatName(raw)).slice(0, 100).trim();
    const known = await db.from("drive_series").select("id, category, name").eq("category", category).eq("name", name).maybeSingle();
    if (known.error) throw new Error(`series: ${known.error.message}`);
    const made = known.data ? known : await db.from("drive_series").insert({ category, name }).select("id, category, name").single();
    if (made.error) throw new Error(`series: ${made.error.message}`);
    seriesOf.set(format, made.data!);
    const { error: le } = await db.from("event_formats").update({ drive_series_id: made.data!.id }).eq("id", format);
    if (le) throw new Error(`place of the series: ${le.message}`);
    const running = planned.filter((x) => ["confirmed", "understaffed", "completed"].includes(x.status));
    const { error: se } = running.length ? await db.from("event_workspaces").upsert(running.map((x) => ({ event_id: x.id, series_id: made.data!.id })), { onConflict: "event_id" }) : { error: null };
    if (se) throw new Error(`series of events: ${se.message}`);
  }
  // The earlier run's workspace with the team's material, so the next run can copy it. The playbook
  // insert below asks for a sync, which writes the app's two Docs next to it.
  for (const r of rows) {
    const ev = (events ?? []).find((e) => e.id === r.event_id)!;
    const files = MATERIAL.find((m) => m.match.test(ev.title))?.files ?? [];
    if (!files.length) continue;
    const drive = new DbDriveClient(db, opts.workspacesRoot || FAKE_WORKSPACES_ROOT);
    const series = seriesOf.get(ev.format_id!);
    if (!series) continue;
    const place = [series.category, series.name];
    const path = [...place, editionName(berlinDate(ev.starts_at), ev.title)];
    const folder = await drive.ensureFolder(path);
    const { error: ce } = await db.from("drive_series").update({ folder_choice: (await drive.ensureFolder(place)).id }).eq("id", series.id);
    if (ce) throw new Error(`series folder: ${ce.message}`);
    const { error: fe } = await db.from("fake_drive_files").upsert(
      files.map(([name, mime], i) => ({ id: `${folder.id}-m${i + 1}`, folder_id: folder.id, file_name: name, mime_type: mime, size: 20_000 + i * 7_000, modified_at: r.updated_at })),
      { onConflict: "id", ignoreDuplicates: true }
    );
    if (fe) throw new Error(`workspace material: ${fe.message}`);
    const { error: we } = await db.from("event_workspaces").upsert({ event_id: ev.id, series_id: series.id, folder_id: folder.id, folder_url: folder.url, folder_path: path.join("/") }, { onConflict: "event_id" });
    if (we) throw new Error(`workspace: ${we.message}`);
  }
  if (rows.length) {
    const { error: e } = await db.from("event_playbooks").insert(rows);
    if (e) throw new Error(`playbooks: ${e.message}`);
  }
  // The debriefs, on the runs' reports; a run without one gets its report (counts from its list and team).
  const ids = debriefs.map((d) => d.eventId);
  const [{ data: reports }, { data: lists }, { data: teams }] = await Promise.all([
    db.from("event_reports").select("event_id").in("event_id", ids),
    db.from("attendance_lists").select("event_id, headcount").in("event_id", ids),
    db.from("assignments").select("event_id").in("event_id", ids).eq("status", "active"),
  ]);
  const has = new Set((reports ?? []).map((r) => r.event_id));
  for (const d of debriefs) {
    const n = d.notes;
    const debrief: ReportUpdate = {
      verdict: n.verdict,
      recommendations: n.recommendations,
      helpers_recommended: n.helpers_recommended,
      contacts: n.contacts,
      money_note: n.money_note,
      could_be_better: n.went_wrong,
      updated_by: d.by,
      updated_at: d.at,
    };
    const { error: re } = has.has(d.eventId)
      ? await db.from("event_reports").update(debrief).eq("event_id", d.eventId)
      : await db.from("event_reports").insert({
          ...debrief,
          event_id: d.eventId,
          went_well: n.went_well,
          intl_participants: (lists ?? []).find((l) => l.event_id === d.eventId)?.headcount ?? 20,
          organizers: (teams ?? []).filter((t) => t.event_id === d.eventId).length,
          created_by: d.by,
          created_at: d.at,
        });
    if (re) throw new Error(`debrief: ${re.message}`);
  }
  return rows.length;
}
