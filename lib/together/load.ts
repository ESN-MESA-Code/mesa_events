// The Semester Quilt / Constellation (`/together`), Semester Wrapped and
// show mode data (M3/M4): typed wrappers of together_data(), wrapped_me()
// and show_data() (migrations 20261213000400 and 000500). Visibility is
// applied in the database per request; nothing here may add names back.
import type { Db } from "@/lib/supabase/session";
import type { Family } from "@/lib/appreciation/colors";

export interface SemesterJson {
  id: string;
  label: string;
  starts_on: string;
  ends_on: string;
  weeks?: number;
  /** null when the semester is not the current one. */
  current_week?: number | null;
}

/**
 * One OC / helper of an event. id and name follow the member's Quilt setting
 * (null for an unnamed dot); star_id / star_name the Constellation setting
 * (star_id null: no star). In the app names are full names; on screens and
 * in public first names, ids opaque and member ids absent.
 */
export interface Contributor {
  role: "oc" | "helper";
  id: string | null;
  name: string | null;
  star_id: string | null;
  star_name: string | null;
}

export interface QuiltEvent {
  id: string;
  title: string;
  slug: string;
  starts_at: string;
  /** 1-based semester week. */
  week: number;
  family: Family;
  category: string | null;
  checkins: number;
  /** How many countries the check-ins came from. */
  countries: number;
  contributors: Contributor[];
  /** The most-reacted public note about the event. */
  top_note: { id: string; body: string; author_label: string; recipient_label: string | null; reactions: number } | null;
}

export interface TogetherData {
  semester: SemesterJson & { weeks: number; current_week: number | null };
  totals: { events: number; people: number; checkins: number; attendees_approx: number; countries: number };
  events: QuiltEvent[];
}

/** The semester (default: the current one) for members; throws for non-members. */
export async function loadTogether(supabase: Db, semester?: string): Promise<TogetherData> {
  const { data, error } = await supabase.rpc("together_data", semester ? { semester } : {});
  if (error) throw new Error(`together: ${error.message}`);
  return data as unknown as TogetherData;
}

export type WrappedData =
  | { available: false; opens_on: string; semester: SemesterJson }
  | {
      available: true;
      opens_on: string;
      semester: SemesterJson;
      name: string;
      first_name: string;
      events: { id: string; title: string; starts_at: string; family: Family; category: string | null; role: "oc" | "helper"; week: number }[];
      events_count: number;
      oc_count: number;
      helper_count: number;
      people_worked_with: number;
      first_time_oc: { event_id: string; title: string; starts_at: string } | null;
      notes_received: number;
      notes_from_participants: number;
    };

/** The viewer's own Semester Wrapped (open in the last 2 weeks of the semester and for earlier ones). */
export async function loadWrapped(supabase: Db, semester?: string): Promise<WrappedData> {
  const { data, error } = await supabase.rpc("wrapped_me", semester ? { semester } : {});
  if (error) throw new Error(`wrapped: ${error.message}`);
  return data as unknown as WrappedData;
}

export type ShowAudience = "members" | "public";
export type ShowWindow = "two_weeks" | "four_weeks" | "semester";

export interface ShowNote {
  id: string;
  body: string;
  drawing_svg: string | null;
  drawing_alt: string | null;
  /** "Anonymous", a first name, "A member", a participant's name / "A participant", "A former member". */
  author_label: string;
  /** First name, a team's board name, or "OC" (a participant's thank-you to several OCs). */
  recipient_label: string | null;
  source: "member" | "participant";
  event_title: string | null;
  created_at: string;
  hearts: number;
  reactions: number;
}

export interface ShowData {
  audience: ShowAudience;
  time_window: ShowWindow;
  generated_at: string;
  semester: SemesterJson & { weeks: number; current_week: number };
  /** Organisation-wide, in the time window. */
  totals: { events: number; volunteers: number; checkins: number; attendees_approx: number; countries: number; notes: number };
  /** Largest first; under 3 people grouped as { code: "other", total, countries }. */
  country_totals: { code: string; total: number; countries?: number }[];
  /** The whole semester (public audience: public events only); contributors without member ids. */
  quilt: { event_id: string; title: string; starts_at: string; week: number; family: Family; category: string | null; checkins: number; contributors: Contributor[] }[];
  /** Up to 12, ranked by recency and reactions; at most 280 characters each. */
  notes: ShowNote[];
  spotlight: { event_id: string; title: string; starts_at: string; family: Family; category: string | null; contributors: Contributor[]; thank_you: { body: string; author_label: string } | null }[];
  upcoming: { title: string; slug: string; starts_at: string; family: Family; category: string | null }[];
}

/**
 * Show mode data. 'members' needs a member's client; 'public' works with an
 * anon client (the server checks the signed show link first) while the
 * appreciation flag is on in the database.
 */
export async function loadShow(supabase: Db, audience: ShowAudience, window: ShowWindow = "semester"): Promise<ShowData> {
  const { data, error } = await supabase.rpc("show_data", { audience, time_window: window });
  if (error) throw new Error(`show: ${error.message}`);
  return data as unknown as ShowData;
}
