// The staging demo's appreciation side (2026-12-13), called by seedStaging()
// (lib/staging/seed.ts) once the events, rosters and attendance exist:
// the feature switched on, most members through the visibility step with a
// mix of levels, Sugar notes between people who worked together (drawings,
// private ones, team boards, an anonymous one waiting for its recipient, a
// reported one), reactions, participants' thank-yous (approved and one
// waiting for the OC) and feedback ratings with a few comments.
// removeAppreciationStaging() takes it out again (feedback goes with its events).
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import type { AppRole } from "@/lib/roles";
import { semesterIdOf } from "@/lib/appreciation/semester";
import { sanitizeSugarSvg } from "@/lib/sugar/svg";
import { DEMO_PEOPLE, person } from "@/lib/staging/people";

type Db = SupabaseClient<Database>;
type NoteRow = Database["public"]["Tables"]["sugar_notes"]["Insert"];

interface Random {
  next(): number;
  int(min: number, max: number): number;
  pick<T>(list: readonly T[]): T;
  uuid(): string;
}

/** An ESN event of the seed, as far as appreciation needs it (people by key). */
export interface AppreciationEvent {
  id: string;
  title: string;
  startsAt: string;
  status: string;
  oc: string | null;
  helpers: string[];
}

export interface AppreciationSummary {
  onboarded: number;
  notes: number;
  participantNotes: number;
  reactions: number;
  feedback: number;
}

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

function check<T>(res: { data: T; error: { message: string } | null }, what: string): NonNullable<T> {
  if (res.error) throw new Error(`Staging appreciation, ${what}: ${res.error.message}`);
  return (res.data ?? []) as NonNullable<T>;
}

/** Hand-drawn-looking doodles from the pad's palette, in the canonical form the database accepts. */
function drawing(raw: string): string {
  const r = sanitizeSugarSvg(`<svg viewBox="0 0 358 150">${raw}</svg>`);
  if (!r.ok || !r.svg) throw new Error("Staging appreciation: a demo drawing is not valid");
  return r.svg;
}
const DRAWINGS: { svg: string; alt: string }[] = [
  { svg: drawing('<path d="M 179 128 C 96 76 120 18 179 56 C 238 18 262 76 179 128 Z" fill="#EC008C"/>'), alt: "A big magenta heart" },
  {
    svg: drawing(
      '<path d="M 60 110 L 90 40 L 120 110" stroke="#00AEEF" stroke-width="5"/><path d="M 140 110 L 170 60 L 200 110" stroke="#00AEEF" stroke-width="5"/><path d="M 250 50 m -18 0 a 18 18 0 1 0 36 0 a 18 18 0 1 0 -36 0" stroke="#F47B20" stroke-width="4"/>'
    ),
    alt: "Mountains and a sun",
  },
  {
    svg: drawing(
      '<path d="M 179 25 L 196 62 L 236 66 L 206 92 L 214 132 L 179 112 L 144 132 L 152 92 L 122 66 L 162 62 Z" stroke="#F47B20" stroke-width="4"/><path d="M 60 120 C 90 100 110 140 140 120" stroke="#7AC143" stroke-width="3"/>'
    ),
    alt: "A star",
  },
  {
    svg: drawing(
      '<path d="M 179 75 m -50 0 a 50 50 0 1 0 100 0 a 50 50 0 1 0 -100 0" stroke="#1D1B3A" stroke-width="4"/><path d="M 160 62 L 160 66" stroke="#1D1B3A" stroke-width="6"/><path d="M 198 62 L 198 66" stroke="#1D1B3A" stroke-width="6"/><path d="M 150 88 C 165 108 193 108 208 88" stroke="#EC008C" stroke-width="4"/>'
    ),
    alt: "A smiling face",
  },
];

const MEMBER_NOTES = [
  "Thank you for staying until the very end and helping with the clean-up!",
  "You made everyone feel welcome – the new people kept talking about you.",
  "That was the smoothest check-in we ever had. Teamwork!",
  "Thanks for jumping in last minute, you saved the evening.",
  "Your playlist carried the whole night 🎶",
  "Best co-organiser I could ask for. Same again next month?",
  "Thanks for keeping an eye on the group on the way back.",
  "You explained the rules so well that even I understood them.",
  "So much energy! Thanks for getting everyone dancing.",
  "Thank you for the photos – they are amazing.",
  "Thanks for handling the tickets, I would have been lost.",
  "The quiz questions were brilliant. People are still arguing about question 7.",
];
const TEAM_NOTES: Array<[AppRole, string]> = [
  ["events", "Thanks for planning such a full semester – there was something for everyone."],
  ["comms", "The event posts look so good this semester. People keep asking who designs them!"],
  ["executive", "Thank you for always having an open ear in the office hours."],
  ["finance", "Reimbursed within two days – thank you, Finance team!"],
  ["hr", "Thank you for the welcome evening for the new members ❤️"],
];
const PARTICIPANT_NOTES = [
  "Best trip of my exchange so far, thank you so much!",
  "I came alone and left with ten new friends. Thank you!",
  "Super well organised, thanks for everything.",
  "Thank you for making us feel at home in Munich.",
  "Danke! Already looking forward to the next one.",
];
const IMPROVE = ["Maybe a bit more time at the main stop.", "A bigger room next time – it got crowded.", "More vegetarian food please!", "Start a little earlier, the last train is early.", "Name tags would help to remember everyone."];

/** People who skip the visibility step for now, and the ones who chose less than Public. */
const NOT_ONBOARDED = ["emil", "marta", "hiro", "kwame"];
const LEVELS: Record<string, Partial<Record<"visibility_quilt" | "visibility_constellation" | "visibility_screens", "members" | "hidden">>> = {
  kenji: { visibility_quilt: "members", visibility_screens: "members" },
  zeynep: { visibility_quilt: "hidden", visibility_constellation: "hidden", visibility_screens: "hidden" },
  oskar: { visibility_screens: "members" },
  lea: { visibility_constellation: "hidden" },
  hannah: { visibility_quilt: "members", visibility_screens: "hidden" },
  giulia: { visibility_constellation: "members" },
};

export async function seedAppreciationStaging(db: Db, o: { rng: Random; now: number; events: AppreciationEvent[] }): Promise<AppreciationSummary> {
  const { rng, now } = o;
  const pid = (key: string) => person(key).id;
  const iso = (t: number) => new Date(t).toISOString();

  // The feature on; the visibility step done by most, with a mix of choices.
  check(await db.from("app_settings").upsert({ key: "appreciation", value: true }), "feature flag");
  const members = DEMO_PEOPLE.filter((p) => !p.newcomer);
  let onboarded = 0;
  for (const p of DEMO_PEOPLE) {
    const done = !p.newcomer && !NOT_ONBOARDED.includes(p.key);
    // Whoever has not chosen yet is on "Members only", as real new members are: nothing is preselected for public.
    const level = done ? "public" : "members";
    if (done) onboarded++;
    check(
      await db
        .from("profiles")
        .update({
          visibility_quilt: level, visibility_constellation: level, visibility_screens: level, ...LEVELS[p.key],
          onboarding_completed_at: done ? iso(now - rng.int(3, 60) * DAY) : null,
          // Who has not been through the first start is asked "Academy or app" as well.
          first_start: done ? "app" : null,
        })
        .eq("id", p.id),
      "visibility"
    );
  }

  const ran = o.events
    .filter((e) => ["confirmed", "understaffed", "completed"].includes(e.status) && Date.parse(e.startsAt) < now - 3 * HOUR && e.oc)
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  const recent = ran.filter((e) => Date.parse(e.startsAt) > now - 120 * DAY);

  // Member notes between people who worked on the same event.
  const notes: NoteRow[] = [];
  const when = (e: AppreciationEvent, maxDays = 3) => Math.min(now - 10 * 60_000, Date.parse(e.startsAt) + rng.int(10, 24 * maxDays) * HOUR);
  const note = (row: Omit<NoteRow, "semester" | "id"> & { created_at: string }): NoteRow => {
    // Every column in every row: a bulk insert fills missing ones with null, not their defaults.
    const blank = {
      source: "member", author_member_id: null, author_participant_id: null, author_display_name: null, is_anonymous: false, recipient_member_id: null, recipient_team: null,
      visibility: "public", status_before_report: null, drawing_svg: null, drawing_alt: null, event_id: null, batch_id: null,
    } as const;
    const full = { id: rng.uuid(), ...blank, ...row, semester: semesterIdOf(new Date(row.created_at)), updated_at: row.created_at } as NoteRow;
    notes.push(full);
    return full;
  };
  for (const [i, e] of recent.entries()) {
    const crew = [e.oc!, ...e.helpers];
    if (crew.length < 2) continue;
    const pairs = rng.int(1, Math.min(3, crew.length));
    for (let k = 0; k < pairs; k++) {
      const from = rng.pick(crew);
      const to = rng.pick(crew.filter((c) => c !== from));
      const d = (i + k) % 4 === 0 ? rng.pick(DRAWINGS) : null;
      const priv = rng.next() < 0.18;
      note({
        author_member_id: pid(from), recipient_member_id: pid(to), body: rng.pick(MEMBER_NOTES), event_id: e.id,
        visibility: priv ? "private" : "public", status: "visible", is_anonymous: priv && rng.next() < 0.5,
        drawing_svg: d?.svg ?? null, drawing_alt: d?.alt ?? null, created_at: iso(when(e, 3)),
      });
    }
  }
  // Team boards, one anonymous.
  for (const [i, [team, body]] of TEAM_NOTES.entries()) {
    const from = rng.pick(members.filter((p) => !p.roles.includes(team)));
    note({
      author_member_id: from.id, recipient_team: team, body, visibility: "public", status: "visible", is_anonymous: i === 2,
      drawing_svg: i === 0 ? DRAWINGS[2]!.svg : null, drawing_alt: i === 0 ? DRAWINGS[2]!.alt : null, created_at: iso(now - rng.int(2, 30) * DAY),
    });
  }
  // Waiting for the recipient (the OC persona): an anonymous public note.
  const lastOfChloe = [...recent].reverse().find((e) => e.oc === "chloe" || e.helpers.includes("chloe"));
  note({
    author_member_id: pid("tomasz"), recipient_member_id: pid("chloe"), is_anonymous: true, visibility: "public", status: "pending",
    body: "I never told you, but your first event as OC was the reason I joined. Thank you!", event_id: lastOfChloe?.id ?? null,
    drawing_svg: DRAWINGS[0]!.svg, drawing_alt: DRAWINGS[0]!.alt, created_at: iso(now - 5 * HOUR),
  });
  // Private, to the member persona.
  note({ author_member_id: pid("amara"), recipient_member_id: pid("hannah"), visibility: "private", status: "visible", body: "Thanks for always saying yes when we are short of helpers. It does not go unnoticed!", created_at: iso(now - 2 * DAY) });
  // Reported, waiting for Board/HR.
  const reported = note({ author_member_id: pid("kwame"), recipient_member_id: pid("diego"), visibility: "public", status: "reported", status_before_report: "visible", body: "Thanks I guess, even though you were late again…", created_at: iso(now - 3 * DAY) });
  // Older ones for earlier semesters (Wrapped, the Quilt's history).
  for (const e of ran.filter((x) => Date.parse(x.startsAt) <= now - 120 * DAY).slice(-12)) {
    if (!e.helpers.length) continue;
    note({ author_member_id: pid(e.helpers[0]!), recipient_member_id: pid(e.oc!), body: rng.pick(MEMBER_NOTES), event_id: e.id, visibility: "public", status: "visible", created_at: iso(when(e, 3)) });
  }

  // Participants: thank-yous to the OC and ratings.
  const feedbackEvents = recent.slice(-10);
  const rows = feedbackEvents.length
    ? check(await db.from("participants").select("id, event_id, first_name, attendee_key, created_at").in("event_id", feedbackEvents.map((e) => e.id)).order("created_at"), "participants")
    : [];
  const feedback: Database["public"]["Tables"]["event_feedback"]["Insert"][] = [];
  let participantNotes = 0;
  for (const [i, e] of feedbackEvents.entries()) {
    const people = rows.filter((r) => r.event_id === e.id);
    for (const p of people) {
      // Kiosk check-ins have no browser key: they cannot rate from their phone.
      if (!p.attendee_key || rng.next() > 0.5) continue;
      const rating = rng.next() < 0.6 ? 5 : rng.next() < 0.7 ? 4 : rng.int(2, 3);
      const at = iso(Math.min(now - 60_000, Date.parse(e.startsAt) + rng.int(3, 40) * HOUR));
      feedback.push({ event_id: e.id, participant_id: p.id, attendee_key: p.attendee_key, verified: true, rating, improve_text: rng.next() < 0.2 ? rng.pick(IMPROVE) : null, created_at: at, updated_at: at });
    }
    // A couple from browsers the platform did not recognise.
    for (let k = 0; k < (i % 3); k++) {
      const at = iso(Math.min(now - 60_000, Date.parse(e.startsAt) + rng.int(3, 40) * HOUR));
      feedback.push({ event_id: e.id, participant_id: null, attendee_key: rng.uuid(), verified: false, rating: rng.int(3, 5), improve_text: null, created_at: at, updated_at: at });
    }
    const thanker = people.find((p) => p.attendee_key);
    if (thanker && i % 2 === 0) {
      const latest = i === feedbackEvents.length - 1 || i === feedbackEvents.length - 2;
      note({
        source: "participant", author_participant_id: thanker.id, author_display_name: rng.next() < 0.7 ? thanker.first_name : null, recipient_member_id: pid(e.oc!),
        body: rng.pick(PARTICIPANT_NOTES), event_id: e.id, visibility: "public", status: latest ? "pending" : "visible", created_at: iso(when(e, 2)),
      });
      participantNotes++;
    }
  }

  for (let i = 0; i < notes.length; i += 200) check(await db.from("sugar_notes").insert(notes.slice(i, i + 200)), "notes");
  if (feedback.length) check(await db.from("event_feedback").insert(feedback), "feedback");

  // Reactions on public, visible notes – never the author's own.
  const reactions: Database["public"]["Tables"]["sugar_reactions"]["Insert"][] = [];
  const kinds = ["heart", "heart", "heart", "clap", "laugh", "sparkle"] as const;
  for (const n of notes.filter((x) => x.visibility === "public" && x.status === "visible")) {
    const seen = new Set<string>();
    for (let k = rng.int(0, 5); k > 0; k--) {
      const who = rng.pick(members).id;
      const kind = rng.pick(kinds);
      if (who === n.author_member_id || seen.has(`${who}|${kind}`)) continue;
      seen.add(`${who}|${kind}`);
      reactions.push({ note_id: n.id!, member_id: who, kind, created_at: iso(Math.min(now - 60_000, Date.parse(n.created_at!) + rng.int(1, 48) * HOUR)) });
    }
  }
  if (reactions.length) check(await db.from("sugar_reactions").insert(reactions), "reactions");
  check(await db.from("sugar_reports").insert({ note_id: reported.id!, reporter_member_id: pid("diego"), reason: "Feels like a dig, not a thank-you.", created_at: iso(now - 2 * DAY) }), "report");

  return { onboarded, notes: notes.length - participantNotes, participantNotes, reactions: reactions.length, feedback: feedback.length };
}

/** Notes by or to demo members (participant notes to them included), reports, reactions and unread marks go with them. */
export async function removeAppreciationStaging(db: Db, demoIds: string[]): Promise<void> {
  check(await db.from("sugar_notes").delete().in("author_member_id", demoIds), "old notes by demo members");
  check(await db.from("sugar_notes").delete().in("recipient_member_id", demoIds), "old notes to demo members");
  check(await db.from("sugar_seen").delete().in("profile_id", demoIds), "old unread marks");
}
