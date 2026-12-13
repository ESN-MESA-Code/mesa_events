// The public feedback flow (/feedback, M2) on the server: the page and
// app/api/feedback call these with the service-role client. The browser's
// attendee key comes from the request; the visitor's IP never leaves the
// server – only a keyed hash, which changes daily, goes to the rate limits
// of the feedback RPCs (migration 20261213000300). Inputs are validated
// here (zod) and again in the database.
import crypto from "node:crypto";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import type { Family } from "@/lib/appreciation/colors";

type Db = SupabaseClient<Database>;

export interface FeedbackOc {
  id: string;
  first_name: string;
}

export interface FeedbackEvent {
  event_id: string;
  title: string;
  slug: string;
  starts_at: string;
  ends_at: string | null;
  family: Family;
  category: string | null;
  /** Feedback (and thank-yous) close then: 7 days after the event. */
  closes_at: string;
  /** The OC as thank-you recipients ("Whole OC" + each first name). */
  oc: FeedbackOc[];
  /** This browser's rating so far (only with includeRated). */
  my_rating: number | null;
}

export interface RecentEvent {
  event_id: string;
  title: string;
  slug: string;
  starts_at: string;
  family: Family;
  category: string | null;
  oc: FeedbackOc[];
}

export type FeedbackError = "invalid_input" | "rate_limited" | "closed" | "not_found" | "failed";
export type FeedbackResult<T> = { ok: true; data: T } | { ok: false; error: FeedbackError; message: string };

// ── The visitor ─────────────────────────────────────────────────────────────
/** The client IP from the proxy headers (first X-Forwarded-For entry), or "unknown". */
export function clientIp(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || headers.get("x-real-ip")?.trim() || "unknown";
}

/**
 * HMAC-SHA256 of the IP with a server secret and the UTC day: the rate
 * limits can count requests per visitor without storing their address.
 * FEEDBACK_IP_SECRET, else the service-role key (both server-only).
 */
export function hashIp(ip: string, secret = process.env.FEEDBACK_IP_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY || "", day = new Date().toISOString().slice(0, 10)): string {
  if (!secret) throw new Error("FEEDBACK_IP_SECRET or SUPABASE_SERVICE_ROLE_KEY must be set");
  return crypto.createHmac("sha256", secret).update(`${day}|${ip}`).digest("hex").slice(0, 32);
}

// ── Inputs ──────────────────────────────────────────────────────────────────
const key = z.uuid();
const id = z.uuid();

export const namesInput = z.object({ event: id, prefix: z.string().trim().min(2).max(40), key });
export const claimInput = z.object({ event: id, participant: id, key });
export const submitInput = z.object({
  event: id,
  key,
  rating: z.number().int().min(1).max(5).nullish(),
  improve: z.string().max(1000).nullish(),
  thanks: z.string().max(500).nullish(),
  /** OC member ids; empty or missing = the whole OC. */
  thanksTo: z.array(id).max(20).nullish(),
  /** "Can be shown on their public board" (default on). */
  thanksPublic: z.boolean().nullish(),
  /** "Sign as" (the name cached at check-in). */
  signAs: z.string().max(40).nullish(),
  /** The row picked in the unrecognised-browser flow. */
  participant: id.nullish(),
  /** Honeypot: a field people never see; bots fill it. */
  website: z.string().max(200).nullish(),
});
export type SubmitInput = z.infer<typeof submitInput>;

function failure(error: { code?: string; message: string }): FeedbackResult<never> {
  if (error.code === "MS429") return { ok: false, error: "rate_limited", message: error.message };
  if (error.code === "42501") return { ok: false, error: "closed", message: error.message };
  if (error.code === "22023") {
    return /no longer takes feedback/i.test(error.message)
      ? { ok: false, error: "closed", message: error.message }
      : { ok: false, error: "invalid_input", message: error.message };
  }
  console.error("Feedback failed:", error.message);
  return { ok: false, error: "failed", message: "Something went wrong – please try again." };
}

const invalid = (issues: z.ZodError): FeedbackResult<never> => ({
  ok: false,
  error: "invalid_input",
  message: issues.issues.map((i) => `${i.path.join(".") || "input"}: ${i.message}`).join("; "),
});

// ── Reads ───────────────────────────────────────────────────────────────────
/** Recognised browser: the events this key checked in to that still take feedback (unrated ones unless includeRated). */
export async function openFeedbackEvents(db: Db, attendeeKey: string, includeRated = false): Promise<FeedbackResult<FeedbackEvent[]>> {
  if (!key.safeParse(attendeeKey).success) return { ok: true, data: [] };
  const { data, error } = await db.rpc("feedback_open_events", { attendee: attendeeKey, include_rated: includeRated });
  if (error) return failure(error);
  return { ok: true, data: (data ?? []) as unknown as FeedbackEvent[] };
}

/** Unrecognised browser: "Were you at one of these?" (the last 7 days). */
export async function recentFeedbackEvents(db: Db): Promise<FeedbackResult<RecentEvent[]>> {
  const { data, error } = await db.rpc("feedback_recent_events");
  if (error) return failure(error);
  return { ok: true, data: (data ?? []) as unknown as RecentEvent[] };
}

/** Names on an event's list matching what the visitor typed: "Maria K." (≥ 2 letters, at most 10). */
export async function searchAttendeeNames(db: Db, raw: unknown, ipHash: string): Promise<FeedbackResult<{ participant_id: string; label: string }[]>> {
  const input = namesInput.safeParse(raw);
  if (!input.success) return invalid(input.error);
  const { data, error } = await db.rpc("feedback_event_names", { event: input.data.event, prefix: input.data.prefix, attendee: input.data.key, ip_hash: ipHash });
  if (error) return failure(error);
  return { ok: true, data: data ?? [] };
}

/** Links this browser to the picked row: "linked" | "already_yours" | "unverified". */
export async function claimAttendance(db: Db, raw: unknown, ipHash: string): Promise<FeedbackResult<"linked" | "already_yours" | "unverified">> {
  const input = claimInput.safeParse(raw);
  if (!input.success) return invalid(input.error);
  const { data, error } = await db.rpc("feedback_claim", { event: input.data.event, participant: input.data.participant, attendee: input.data.key, ip_hash: ipHash });
  if (error) return failure(error);
  return { ok: true, data: data as "linked" | "already_yours" | "unverified" };
}

/** Rating (saved on tap), improvement text and thank-you – any of them. */
export async function submitFeedback(db: Db, raw: unknown, ipHash: string): Promise<FeedbackResult<{ verified: boolean; rated: boolean; notes: number }>> {
  const input = submitInput.safeParse(raw);
  if (!input.success) return invalid(input.error);
  const i = input.data;
  const { data, error } = await db.rpc("feedback_submit", {
    event: i.event,
    attendee: i.key,
    ip_hash: ipHash,
    rating: i.rating ?? undefined,
    improve: i.improve?.trim() || undefined,
    thanks: i.thanks?.trim() || undefined,
    thanks_to: i.thanksTo?.length ? i.thanksTo : undefined,
    thanks_public: i.thanksPublic ?? true,
    sign_as: i.signAs?.trim() || undefined,
    participant: i.participant ?? undefined,
    honeypot: i.website ?? undefined,
  });
  if (error) return failure(error);
  const r = data as { verified: boolean; rated: boolean; notes: number };
  return { ok: true, data: { verified: r.verified, rated: r.rated, notes: r.notes } };
}
