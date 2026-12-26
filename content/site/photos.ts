// The website's photo slots. Each slot names a file in public/site/photos/
// (see the README there): drop a photo in with that name and the slot shows
// it at the next build or revalidation – until then the slot is a flat ESN
// colour field of the right shape, so the layout already reads photo-led.
//
// Every photo needs real alt text (the type refuses an empty one) and a
// consent note: only photos whose recognisable people agreed to be on the
// public website. TODO(content): photo consent – which photos may be used
// publicly, and who keeps the consent records (open question, design doc).

export type SiteTone = "blue" | "cyan" | "magenta" | "green" | "orange";

export type SitePhoto = {
  /** Path under public/, e.g. "/site/photos/hero.jpg" */
  src: `/site/photos/${string}`;
  /** What the photo shows, for people who cannot see it. Required, never empty. */
  alt: string;
  /** Photographer, shown small on the photo; null until known */
  credit: string | null;
  /** Whose consent covers this photo (or "none needed – no recognisable people") */
  consent: string;
  /** Focal point in percent (object-position), default centre */
  focus?: { x: number; y: number };
  /** A drawing or card: shown whole on the colour field, never cropped. */
  whole?: boolean;
  /** Colour of the placeholder field and of the VIM overlay on banners */
  tone: SiteTone;
};

type NonEmpty<S extends string> = S extends "" ? never : S;

/** A photo slot; alt text must be a non-empty string (checked by the type and tests/unit/sitePhotos.test.ts). */
export function photo<A extends string>(p: Omit<SitePhoto, "alt"> & { alt: NonEmpty<A> }): SitePhoto {
  return p;
}

const PENDING = "TODO: consent of the people shown";
/** Event photos taken over from the section's previous website (mesa.esn-germany.de, files on ESN Germany's Directus, 2026-12-19). */
const OLD_SITE = "Shown on the section's previous website (mesa.esn-germany.de); TODO: PR to confirm reuse on the new site";

export const PHOTOS = {
  hero: photo({
    src: "/site/photos/hero.jpg",
    alt: "A big ESN MESA group on a mountain top in the Alps, holding the ESN MESA München banner",
    credit: null,
    consent: OLD_SITE,
    focus: { x: 50, y: 40 },
    tone: "blue",
  }),
  esncard: photo({
    src: "/site/photos/esncard.webp",
    alt: "A sample ESNcard: the ESN MESA mascot, a plush Wolpertinger, as the card holder “MESAtinger”, studying at LMU Munich",
    credit: null,
    consent: "None needed – the section's mascot, no people",
    whole: true,
    tone: "orange",
  }),
  getInvolved: photo({
    src: "/site/photos/get-involved.jpg",
    alt: "Four ESN MESA volunteers with litter pickers and full rubbish bags at a river clean-up",
    credit: null,
    consent: OLD_SITE,
    focus: { x: 50, y: 22 }, // wide screens cut the heads off
    tone: "green",
  }),
  about: photo({
    src: "/site/photos/about.jpg",
    alt: "ESN MESA members and exchange students with the ESN MESA München banner on Marienplatz, in front of the Neues Rathaus",
    credit: null,
    consent: OLD_SITE,
    tone: "blue",
  }),
  together: photo({
    src: "/site/photos/together.jpg",
    alt: "A large ESN MESA group with ESN, rainbow and EU flags at a Pride parade",
    credit: null,
    consent: OLD_SITE,
    tone: "magenta",
  }),
  munich: photo({
    src: "/site/photos/munich.jpg",
    alt: "Munich's skyline with the towers of the Frauenkirche, seen from a distance",
    credit: null,
    consent: "none needed – no recognisable people (stock photo from the previous website, Pixabay licence)",
    tone: "blue",
  }),
  office: photo({
    src: "/site/photos/office.jpg",
    alt: "The entrance of the ESN MESA office at Schellingstraße 7",
    credit: null,
    consent: "none needed – no recognisable people",
    tone: "blue",
  }),
} as const;

/**
 * "Life at ESN MESA" on Home: a bento grid, the first one large. Only photos
 * whose file is there are shown (components/site/Gallery.tsx); add more
 * entries (life-5.jpg, …) as photos come in.
 */
export const GALLERY: SitePhoto[] = [
  photo({ src: "/site/photos/life-1.jpg", alt: "An ESN MESA trip group with two ESN MESA banners at the harbour in Hamburg, the Elbphilharmonie behind them", credit: null, consent: OLD_SITE, tone: "cyan" }),
  photo({ src: "/site/photos/life-2.jpg", alt: "Students painting ceramics at an ESN MESA pottery workshop", credit: null, consent: OLD_SITE, tone: "magenta" }),
  photo({ src: "/site/photos/life-3.jpg", alt: "An ESN MESA trip group with the ESN banner in front of a Gothic cathedral portal", credit: null, consent: OLD_SITE, tone: "orange" }),
  photo({ src: "/site/photos/life-4.jpg", alt: "The tower of Munich's Neues Rathaus on Marienplatz under a cloudy sky", credit: null, consent: "none needed – no recognisable people", tone: "blue" }),
  PHOTOS.together,
];
