import { supabaseAdmin } from "@/lib/supabase/admin";
import {
  claimAttendance,
  clientIp,
  hashIp,
  openFeedbackEvents,
  recentFeedbackEvents,
  searchAttendeeNames,
  submitFeedback,
  type FeedbackResult,
} from "@/lib/feedback/public";

// The participant feedback API (public, no login; lib/feedback/public.ts):
//   GET  /api/feedback?key=<attendee key>   → { open: [...], recent: [...] }
//   POST /api/feedback { action: "names",  event, prefix, key }
//                      { action: "claim",  event, participant, key }
//                      { action: "submit", event, key, rating?, improve?, thanks?, thanksTo?, thanksPublic?, signAs?, participant?, website? }
// Answers { ok: true, data } or { ok: false, error, message } (429 when rate limited).
export const dynamic = "force-dynamic";

const MAX_BODY = 16 * 1024;
const HEADERS = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" };

function reply<T>(result: FeedbackResult<T>) {
  const status = result.ok ? 200 : result.error === "rate_limited" ? 429 : result.error === "failed" ? 500 : result.error === "closed" ? 403 : 400;
  return Response.json(result, { status, headers: HEADERS });
}

export async function GET(request: Request) {
  const db = supabaseAdmin();
  const key = new URL(request.url).searchParams.get("key") ?? "";
  const [open, recent] = await Promise.all([openFeedbackEvents(db, key), recentFeedbackEvents(db)]);
  if (!open.ok) return reply(open);
  if (!recent.ok) return reply(recent);
  return reply({ ok: true, data: { open: open.data, recent: recent.data } });
}

export async function POST(request: Request) {
  const length = Number(request.headers.get("content-length") ?? "0");
  if (length > MAX_BODY) return reply({ ok: false, error: "invalid_input", message: "Too much text." });
  let body: unknown;
  try {
    const text = await request.text();
    if (text.length > MAX_BODY) return reply({ ok: false, error: "invalid_input", message: "Too much text." });
    body = JSON.parse(text);
  } catch {
    return reply({ ok: false, error: "invalid_input", message: "Not JSON." });
  }
  const action = (body as { action?: unknown } | null)?.action;
  const db = supabaseAdmin();
  const ipHash = hashIp(clientIp(request.headers));
  switch (action) {
    case "names":
      return reply(await searchAttendeeNames(db, body, ipHash));
    case "claim":
      return reply(await claimAttendance(db, body, ipHash));
    case "submit":
      return reply(await submitFeedback(db, body, ipHash));
    default:
      return reply({ ok: false, error: "invalid_input", message: "Unknown action." });
  }
}
