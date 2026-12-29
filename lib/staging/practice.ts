// Practice accounts for workshops (staging only, 2026-12-24): "Get my own
// practice account" on /staging creates a new demo member with an event of
// their own next month – they are its OC, two demo helpers are on the roster
// and the description is still to write. So every participant can plan an
// event without 15 people editing the same demo event. The 10 shared roles
// (lib/staging/people.ts) stay for the Events team's, Comms' and Finance's side.
//
// Practice members are demo addresses (practice-07.demo@<domain>), so the
// database's demo rules hold for them (staging_upsert_demo_user refuses
// anything else, and only on a demo database). The seed's clean-up
// (removeStagingData, run by every seed and by "Reset demo data") removes
// them with their events. At most PRACTICE_LIMIT exist at a time.
import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { addMonths, berlinInputToIso, monthOf } from "@/lib/dates";
import { demoEmail, person } from "@/lib/staging/people";
import { demoPassword } from "@/lib/staging/password";
import { settleSeries } from "@/lib/actions/series";
import { EVENTS, type EventKey } from "@/lib/staging/content";

type Db = SupabaseClient<Database>;

export const PRACTICE_LIMIT = 60;
/** created_by of the practice events – how the clean-up finds them. */
export const practiceTag = (domain: string) => `staging-practice.demo@${domain.toLowerCase()}`;
/** The events team member the roster comes from (as in the seed). */
const EVENTS_PERSON = "amara";
const HELPERS = ["kwame", "giulia"] as const;
/** One-evening events that need no trip planning – a practice event should be about the workflow. */
const TEMPLATES: EventKey[] = ["potluck", "boardGames", "languageCafe", "pubQuiz", "karaoke", "museumNight", "sunsetPicnic", "photoWalk"];

const pad2 = (n: number) => String(n).padStart(2, "0");

/** practice-07.demo@esnmesa.org */
export function practiceEmail(n: number, domain: string): string {
  return `practice-${pad2(n)}.demo@${domain}`.toLowerCase();
}

/** The number in a practice address, or null for every other address. */
export function practiceNumber(email: string, domain: string): number | null {
  const m = new RegExp(`^practice-(\\d{2,3})\\.demo@${domain.toLowerCase().replace(/\./g, "\\.")}$`).exec(email.toLowerCase());
  return m ? Number(m[1]) : null;
}

/** The lowest free number from 1, or null when PRACTICE_LIMIT are taken. */
export function nextPracticeNumber(taken: number[]): number | null {
  const used = new Set(taken);
  for (let n = 1; n <= PRACTICE_LIMIT; n++) if (!used.has(n)) return n;
  return null;
}

/** What a participant typed, made safe for a name: no control characters, one space, at most 40 characters. */
export function practiceName(typed: string, n: number): string {
  const clean = typed.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, 40).trim();
  return clean ? `${clean} (practice)` : `Workshop guest ${pad2(n)}`;
}

/** Where practice event n goes: one-evening template, a day of `month` spread over the month. */
export function practicePlan(n: number, month: string): { key: EventKey; date: string } {
  const key = TEMPLATES[(n - 1) % TEMPLATES.length]!;
  const day = 3 + (((n - 1) * 5) % 24);
  return { key, date: `${month.slice(0, 8)}${pad2(day)}` };
}

export class PracticeError extends Error {
  constructor(
    readonly code: "full" | "not_seeded",
    message: string
  ) {
    super(message);
  }
}

export interface PracticeAccount {
  email: string;
  password: string;
  eventId: string;
}

/** The practice members there are now (id and address). */
export async function practiceMembers(db: Db, domain: string): Promise<Array<{ id: string; email: string }>> {
  const { data, error } = await db.from("profiles").select("id, email").like("email", `practice-%.demo@${domain.toLowerCase()}`);
  if (error) throw new Error(`Practice accounts: ${error.message}`);
  return (data ?? []).filter((p) => practiceNumber(p.email, domain) !== null);
}

/**
 * A new practice member with their own event next month. The caller checks
 * the staging gates and the access code; the database refuses unless it is a
 * demo database.
 */
export async function createPracticeAccount(
  db: Db,
  opts: { serviceRoleKey: string; domain: string; name?: string; now?: Date }
): Promise<PracticeAccount> {
  const domain = opts.domain.toLowerCase();
  const now = opts.now ?? new Date();
  const month = addMonths(monthOf(now.toISOString()), 1);

  // Next month's cycle from the demo data: allocated, its description deadline ahead.
  const { data: cycle, error: cycleError } = await db
    .from("planning_cycles")
    .select("id")
    .eq("month", month)
    .eq("created_by", `staging-seed.demo@${domain}`)
    .maybeSingle();
  if (cycleError) throw new Error(`Practice accounts – next month: ${cycleError.message}`);
  if (!cycle) throw new PracticeError("not_seeded", "Next month's demo planning is missing – reset the demo data first.");

  // A free number; two people pressing at once get different ones (the database refuses a taken address).
  let account: { id: string; email: string; n: number } | null = null;
  for (let attempt = 0; attempt < 5 && !account; attempt++) {
    const taken = (await practiceMembers(db, domain)).map((p) => practiceNumber(p.email, domain)!);
    const n = nextPracticeNumber(taken);
    if (n === null) throw new PracticeError("full", `All ${PRACTICE_LIMIT} practice accounts are in use – reset the demo data to start over.`);
    const email = practiceEmail(n, domain);
    const id = randomUUID();
    const { error } = await db.rpc("staging_upsert_demo_user", {
      user_id: id,
      user_email: email,
      user_name: practiceName(opts.name ?? "", n),
      user_password: demoPassword(email, opts.serviceRoleKey),
    });
    if (!error) account = { id, email, n };
    else if (error.code !== "23505") throw new Error(`Practice accounts – member: ${error.message}`);
  }
  if (!account) throw new Error("Practice accounts: no free number after 5 tries – try again.");

  // Their event: OC, two demo helpers, no description yet.
  const { key, date } = practicePlan(account.n, month);
  const plan = EVENTS[key];
  const startsAt = berlinInputToIso(`${date}T${plan.time}`);
  const endsAt = new Date(Date.parse(startsAt) + (("hours" in plan && typeof plan.hours === "number" ? plan.hours : 3) * 3_600_000)).toISOString();
  const events = demoEmail(person(EVENTS_PERSON), domain);
  const eventId = randomUUID();
  const { error: eventError } = await db.from("events").insert({
    id: eventId,
    title: `${plan.title} – practice ${pad2(account.n)}`,
    type: plan.type,
    status: "scheduled",
    starts_at: startsAt,
    ends_at: endsAt,
    location: plan.venue,
    price_cents: plan.priceCents,
    capacity: plan.capacity,
    helpers_needed: HELPERS.length,
    cycle_id: cycle.id,
    created_by: practiceTag(domain),
  });
  if (eventError) throw new Error(`Practice accounts – event: ${eventError.message}`);
  const { error: rosterError } = await db.from("assignments").insert([
    { event_id: eventId, profile_id: account.id, role: "oc", source: "auto", status: "active", created_by: events },
    ...HELPERS.map((h) => ({ event_id: eventId, profile_id: person(h).id, role: "helper", source: "auto", status: "active", created_by: events })),
  ]);
  if (rosterError) throw new Error(`Practice accounts – roster: ${rosterError.message}`);
  // Its series, as when an idea is accepted: one per account, so that nobody works in another one's.
  await settleSeries({ supabase: db }, eventId, { name: `${plan.title}, practice ${pad2(account.n)}` });

  return { email: account.email, password: demoPassword(account.email, opts.serviceRoleKey), eventId };
}

/** The practice event of a practice member (their newest one), or null. */
export async function practiceEventOf(db: Db, profileId: string, domain: string): Promise<string | null> {
  const { data, error } = await db
    .from("assignments")
    .select("event_id, events!inner(created_by, created_at)")
    .eq("profile_id", profileId)
    .eq("role", "oc")
    .eq("events.created_by", practiceTag(domain));
  if (error) throw new Error(`Practice accounts – their event: ${error.message}`);
  return data?.[0]?.event_id ?? null;
}
