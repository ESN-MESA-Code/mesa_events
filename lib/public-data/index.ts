// The public data layer: the ONLY data access of the public website
// (app/(public), components/site – enforced by eslint.config.mjs). It reads
// the site_* views with the anon client and returns plain, typed values.
// A missing view or a database error is logged and answered with [] / null,
// so the pages always render (they fill in at the next revalidation).
import { publicClient } from "./client";
import { eventDetails } from "@/lib/site/description";
import type { ShowData } from "@/lib/together/quilt";
import type { CountryTotal, PublicTogether, QuiltContributor, QuiltPatch, SemesterStats, SiteEvent, SiteEventStatus, SiteFamily, SiteNote } from "./types";

export type * from "./types";
export { REVALIDATE_SECONDS } from "./client";

const FAMILIES: readonly SiteFamily[] = ["party", "trip", "culture", "sport", "social"];
const STATUSES: readonly SiteEventStatus[] = ["upcoming", "cancelled", "past"];

type Row = Record<string, unknown>;

const str = (v: unknown): string | null => (typeof v === "string" && v.trim() !== "" ? v : null);
const num = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) ? v : typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v)) ? Number(v) : 0);

/** Only http and https links leave the site (never javascript: or data: in an href). */
export function safeHttpUrl(v: unknown): string | null {
  const raw = str(v);
  if (!raw) return null;
  try {
    const u = new URL(raw);
    return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : null;
  } catch {
    return null;
  }
}

/**
 * Cover images only from this site (/…) or the Supabase storage's public objects – the
 * Content Security Policy allows no other image host, and the website loads
 * nothing from third parties.
 */
export function safeImageUrl(v: unknown, supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL): string | null {
  const raw = str(v);
  if (!raw) return null;
  // Event covers come as the public object's path (the database does not know
  // its own address – migration 20261213002000): on the Supabase host.
  if (raw.startsWith("/storage/v1/object/public/")) {
    if (!supabaseUrl) return null;
    return safeImageUrl(new URL(raw, supabaseUrl).toString(), supabaseUrl);
  }
  if (raw.startsWith("/") && !raw.startsWith("//")) return raw;
  try {
    const u = new URL(raw);
    const allowed = supabaseUrl ? new URL(supabaseUrl).origin : null;
    // Public storage objects only: the same pattern next.config.ts lets next/image optimise.
    return (u.protocol === "https:" || u.protocol === "http:") && u.origin === allowed && u.pathname.startsWith("/storage/v1/object/public/") ? u.toString() : null;
  } catch {
    return null;
  }
}

/** A drawing as an <img> source: SVG markup never enters the page's DOM. */
export function svgDataUrl(svg: string | null): string | null {
  if (!svg || !svg.trimStart().startsWith("<svg")) return null;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export function toSiteEvent(r: Row): SiteEvent | null {
  const id = str(r.id);
  const slug = str(r.slug);
  const title = str(r.title);
  const startsAt = str(r.starts_at);
  if (!id || !slug || !title || !startsAt) return null;
  const family = str(r.family);
  const status = str(r.status);
  const price = r.price_cents;
  return {
    id,
    slug,
    title,
    startsAt,
    endsAt: str(r.ends_at),
    category: str(r.category),
    family: family && (FAMILIES as readonly string[]).includes(family) ? (family as SiteFamily) : null,
    location: str(r.location),
    meetingPoint: str(r.meeting_point),
    meetingTime: str(r.meeting_time),
    priceCents: price === null || price === undefined || price === "" ? null : num(price),
    priceTba: r.price_tba === true,
    ticketUrl: safeHttpUrl(r.ticket_url),
    coverImageUrl: safeImageUrl(r.cover_image_url),
    description: str(r.description),
    details: eventDetails(r.details),
    status: status && (STATUSES as readonly string[]).includes(status) ? (status as SiteEventStatus) : "upcoming",
    organisers: Array.isArray(r.organisers) ? r.organisers.filter((n): n is string => typeof n === "string" && n.trim() !== "") : [],
    updatedAt: str(r.updated_at),
  };
}

export function toSiteNote(r: Row): SiteNote | null {
  const id = str(r.id);
  const createdAt = str(r.created_at);
  if (!id || !createdAt) return null;
  const text = str(r.text);
  const drawingSvg = str(r.drawing_svg);
  if (!text && !drawingSvg) return null;
  return {
    id,
    text,
    drawingSvg,
    drawingAlt: str(r.drawing_alt),
    authorLabel: str(r.author_label),
    recipientLabel: str(r.recipient_label),
    eventTitle: str(r.event_title),
    eventSlug: str(r.event_slug),
    createdAt,
    hearts: num(r.hearts),
  };
}

export function toSemesterStats(r: Row): SemesterStats | null {
  const semesterId = str(r.semester_id);
  if (!semesterId) return null;
  const totals: CountryTotal[] = Array.isArray(r.country_totals)
    ? r.country_totals.flatMap((c) => {
        const o = (c ?? {}) as Row;
        const code = str(o.code);
        return code ? [{ code: code.toLowerCase(), total: num(o.total) }] : [];
      })
    : [];
  return {
    semesterId,
    label: str(r.label) ?? "This semester",
    startsOn: str(r.starts_on),
    endsOn: str(r.ends_on),
    events: num(r.events),
    volunteers: num(r.volunteers),
    checkins: num(r.checkins),
    attendeesApprox: num(r.attendees_approx),
    countries: num(r.countries),
    countryTotals: totals.sort((a, b) => b.total - a.total),
    notes: num(r.notes),
  };
}

export function toQuiltPatch(r: Row): QuiltPatch | null {
  const semesterId = str(r.semester_id);
  const eventId = str(r.event_id);
  const title = str(r.title);
  const startsAt = str(r.starts_at);
  if (!semesterId || !eventId || !title || !startsAt) return null;
  const family = str(r.family);
  const contributors: QuiltContributor[] = Array.isArray(r.contributors)
    ? r.contributors.flatMap((c) => {
        const o = (c ?? {}) as Row;
        const role = o.role === "oc" || o.role === "helper" ? o.role : null;
        return role ? [{ role, name: str(o.name) }] : [];
      })
    : [];
  return {
    semesterId,
    eventId,
    slug: str(r.slug),
    title,
    startsAt,
    week: num(r.week),
    family: family && (FAMILIES as readonly string[]).includes(family) ? (family as SiteFamily) : null,
    checkins: num(r.checkins),
    contributors,
  };
}

type Db = NonNullable<ReturnType<typeof publicClient>>;
type Result = { data: unknown; error: { message: string; code?: string } | null };

async function read<T>(what: string, query: (db: Db) => PromiseLike<Result>, map: (r: Row) => T | null, retry?: (error: Result["error"]) => ((db: Db) => PromiseLike<Result>) | null): Promise<T[]> {
  const db = publicClient();
  if (!db) return [];
  try {
    let { data, error } = await query(db);
    const second = error && retry ? retry(error) : null;
    if (second) ({ data, error } = await second(db));
    if (error) {
      console.warn(`[public-data] ${what}: ${error.code ?? ""} ${error.message}`.replace(/\s+/g, " "));
      return [];
    }
    return (Array.isArray(data) ? (data as Row[]) : []).map(map).filter((x): x is T => x !== null);
  } catch (err) {
    console.warn(`[public-data] ${what}: ${err instanceof Error ? err.message : String(err)}`);
    return [];
  }
}

const EVENT_COLUMNS =
  "id, slug, title, starts_at, ends_at, category, family, location, meeting_point, meeting_time, price_cents, price_tba, ticket_url, cover_image_url, description, details, status, organisers, updated_at";
// price_tba is optional in the view contract: read again without it when the view lacks the column.
const EVENT_COLUMNS_NO_TBA = EVENT_COLUMNS.replace(" price_tba,", "");

function readEvents(what: string, build: (cols: string) => (db: Db) => PromiseLike<Result>): Promise<SiteEvent[]> {
  return read(what, build(EVENT_COLUMNS), toSiteEvent, (error) => (error && /price_tba/.test(error.message) ? build(EVENT_COLUMNS_NO_TBA) : null));
}

/** Upcoming (and cancelled, still to come) events, soonest first. */
export async function getUpcomingEvents(limit = 60): Promise<SiteEvent[]> {
  // Cancelled events stay "cancelled" after their date: only the ones still ahead are listed.
  const today = new Date(Date.now() - 12 * 3600_000).toISOString();
  return readEvents("site_events upcoming", (cols) => (db) => db.from("site_events").select(cols).or(`status.eq.upcoming,and(status.eq.cancelled,starts_at.gte."${today}")`).order("starts_at", { ascending: true }).limit(limit));
}

/** Past events, most recent first (the events list shows this semester's). */
export async function getPastEvents(limit = 40): Promise<SiteEvent[]> {
  return readEvents("site_events past", (cols) => (db) => db.from("site_events").select(cols).eq("status", "past").order("starts_at", { ascending: false }).limit(limit));
}

export async function getEvent(slug: string): Promise<SiteEvent | null> {
  if (!/^[a-z0-9-]{1,120}$/.test(slug)) return null;
  const rows = await readEvents("site_events by slug", (cols) => (db) => db.from("site_events").select(cols).eq("slug", slug).limit(1));
  return rows[0] ?? null;
}

/** Newest public sugar notes. */
export async function getLatestNotes(limit = 24): Promise<SiteNote[]> {
  return read(
    "site_notes",
    (db) => db.from("site_notes").select("id, text, drawing_svg, drawing_alt, author_label, recipient_label, event_title, event_slug, created_at, hearts").order("created_at", { ascending: false }).limit(limit),
    toSiteNote
  );
}

/** The current (latest) semester's numbers. */
export async function getSemesterStats(): Promise<SemesterStats | null> {
  const rows = await read(
    "site_semester_stats",
    (db) => db.from("site_semester_stats").select("semester_id, label, starts_on, ends_on, events, volunteers, checkins, attendees_approx, countries, country_totals, notes").order("starts_on", { ascending: false }).limit(1),
    toSemesterStats
  );
  return rows[0] ?? null;
}

/** The Semester Quilt: one patch per event of the semester (the latest one unless given). */
export async function getQuilt(semesterId?: string): Promise<QuiltPatch[]> {
  const id = semesterId ?? (await getSemesterStats())?.semesterId;
  if (!id) return [];
  return read(
    "site_quilt",
    (db) => db.from("site_quilt").select("semester_id, event_id, slug, title, starts_at, week, family, checkins, contributors").eq("semester_id", id).order("starts_at", { ascending: true }).limit(200),
    toQuiltPatch
  );
}

/**
 * The semester's Constellation and Quilt for the website: show_data('public')
 * – the same data as an open projector show, with every visibility setting
 * applied at the Public level (first names only for people who chose Public,
 * others unnamed, "Not at all" without a star) – and the events' slugs from
 * site_quilt for the links. Null without data.
 */
export async function getPublicTogether(): Promise<PublicTogether | null> {
  const db = publicClient();
  if (!db) return null;
  try {
    // GET: the function only reads, and the answer joins the data cache.
    const [{ data, error }, patches] = await Promise.all([db.rpc("show_data", { audience: "public", time_window: "semester" }, { get: true }), getQuilt()]);
    if (error) {
      console.warn(`[public-data] show_data: ${error.code ?? ""} ${error.message}`);
      return null;
    }
    const show = data as ShowData | null;
    if (!show?.quilt?.length) return null;
    const slugs = new Map(patches.map((p) => [p.eventId, p.slug]));
    return {
      semester: { id: show.semester.id, weeks: show.semester.weeks, currentWeek: show.semester.current_week },
      events: show.quilt.map((q) => ({
        id: q.event_id,
        title: q.title,
        slug: slugs.get(q.event_id) ?? "",
        starts_at: q.starts_at,
        week: q.week,
        family: q.family,
        category: q.category,
        checkins: q.checkins,
        countries: 0,
        contributors: q.contributors,
        top_note: null,
      })),
    };
  } catch (err) {
    console.warn(`[public-data] show_data: ${err instanceof Error ? err.message : String(err)}`);
    return null;
  }
}
