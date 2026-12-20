import { LOCAL_PARTNERS_SOURCE } from "./partners.generated";

// Partners for the Home strip, /partners and /esncard. Logos: the local
// partners' files from the section's previous website (ESN Germany's
// Directus, 2026-12-19), as WebP in public/site/partners/. A partner without a
// file shows its name as a text logotype.

export type Partner = { name: string; url: string; deal: string | null; logo?: string };

const slug = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
/** The local partners whose logo file is in public/site/partners/<slug>.webp. */
const LOCAL_LOGOS = new Set(["tk-deutschland", "red-bull", "latin-scene-munich", "sightsolve", "backstage", "wombats-hostel", "olydisco", "the-shamrock"]);

export const LOCAL_PARTNERS: Partner[] = LOCAL_PARTNERS_SOURCE.map((p) => (LOCAL_LOGOS.has(slug(p.name)) ? { ...p, logo: `/site/partners/${slug(p.name)}.webp` } : p));

/** National partners (ESN Germany), as listed on the current ESNcard page. */
export const NATIONAL_PARTNERS: Partner[] = [
  { name: "Eurosender", url: "https://www.eurosender.com/", deal: null },
  { name: "Spotahome", url: "https://www.spotahome.com/", deal: null },
  { name: "Wanderlust Trips", url: "https://wanderlust-trips.com/", deal: null },
  { name: "Die Techniker", url: "https://www.tk.de/techniker", deal: null },
  { name: "a&o", url: "https://www.aohostels.com/", deal: null },
];
