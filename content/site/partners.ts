import { LOCAL_PARTNERS_SOURCE } from "./partners.generated";

// Partners for the Home strip and /esncard. No logo files are available yet:
// the strip shows the names as text logotypes. To add a logo, put the file in
// public/site/partners/ and set `logo` (e.g. "/site/partners/backstage.svg").
// TODO(content): logo files and permission to use them (ESN Germany's Directus).

export type Partner = { name: string; url: string; deal: string | null; logo?: string };

export const LOCAL_PARTNERS: Partner[] = LOCAL_PARTNERS_SOURCE;

/** National partners (ESN Germany), as listed on the current ESNcard page. */
export const NATIONAL_PARTNERS: Partner[] = [
  { name: "Eurosender", url: "https://www.eurosender.com/", deal: null },
  { name: "Spotahome", url: "https://www.spotahome.com/", deal: null },
  { name: "Wanderlust Trips", url: "https://wanderlust-trips.com/", deal: null },
  { name: "Die Techniker", url: "https://www.tk.de/techniker", deal: null },
  { name: "a&o", url: "https://www.aohostels.com/", deal: null },
];
