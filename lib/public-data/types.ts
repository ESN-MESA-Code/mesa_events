// The public website's data: the shapes of the database views it reads
// (site_events, site_notes, site_semester_stats, site_quilt). The views apply
// every visibility setting; nothing else is ever read for the website.

export type SiteFamily = "party" | "trip" | "culture" | "sport" | "social";

export type SiteEventStatus = "upcoming" | "cancelled" | "past";

export type SiteEvent = {
  id: string;
  slug: string;
  title: string;
  startsAt: string;
  endsAt: string | null;
  category: string | null;
  family: SiteFamily | null;
  location: string | null;
  meetingPoint: string | null;
  meetingTime: string | null;
  /** null: price to be announced (or not known) */
  priceCents: number | null;
  priceTba: boolean;
  ticketUrl: string | null;
  coverImageUrl: string | null;
  description: string | null;
  status: SiteEventStatus;
  /** First names of the organisers who show publicly (visitors only, never in metadata) */
  organisers: string[];
  updatedAt: string | null;
};

export type SiteNote = {
  id: string;
  text: string | null;
  /** Canonical, sanitised SVG – rendered only as an <img> data: URL, never as markup */
  drawingSvg: string | null;
  drawingAlt: string | null;
  authorLabel: string | null;
  recipientLabel: string | null;
  eventTitle: string | null;
  eventSlug: string | null;
  createdAt: string;
  hearts: number;
};

export type CountryTotal = { code: string; total: number };

export type SemesterStats = {
  semesterId: string;
  label: string;
  startsOn: string | null;
  endsOn: string | null;
  events: number;
  volunteers: number;
  checkins: number;
  attendeesApprox: number;
  countries: number;
  /** code 'other' = the grouped rest */
  countryTotals: CountryTotal[];
  notes: number;
};

export type QuiltContributor = { role: "oc" | "helper"; name: string | null };

export type QuiltPatch = {
  semesterId: string;
  eventId: string;
  slug: string | null;
  title: string;
  startsAt: string;
  week: number;
  family: SiteFamily | null;
  checkins: number;
  contributors: QuiltContributor[];
};
