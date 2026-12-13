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
  /** Colour of the placeholder field and of the VIM overlay on banners */
  tone: SiteTone;
};

type NonEmpty<S extends string> = S extends "" ? never : S;

/** A photo slot; alt text must be a non-empty string (checked by the type and tests/unit/sitePhotos.test.ts). */
export function photo<A extends string>(p: Omit<SitePhoto, "alt"> & { alt: NonEmpty<A> }): SitePhoto {
  return p;
}

const PENDING = "TODO: consent of the people shown";

export const PHOTOS = {
  hero: photo({
    src: "/site/photos/hero.jpg",
    alt: "International students laughing together at an ESN MESA event in Munich",
    credit: null,
    consent: PENDING,
    focus: { x: 50, y: 40 },
    tone: "blue",
  }),
  esncard: photo({
    src: "/site/photos/esncard.jpg",
    alt: "A student holding up a new ESNcard in the ESN MESA office",
    credit: null,
    consent: PENDING,
    tone: "orange",
  }),
  getInvolved: photo({
    src: "/site/photos/get-involved.jpg",
    alt: "ESN MESA volunteers in their team shirts before a welcome event",
    credit: null,
    consent: PENDING,
    tone: "green",
  }),
  about: photo({
    src: "/site/photos/about.jpg",
    alt: "The ESN MESA team on a group photo",
    credit: null,
    consent: PENDING,
    tone: "blue",
  }),
  together: photo({
    src: "/site/photos/together.jpg",
    alt: "Volunteers and participants raising their glasses at the end of an event",
    credit: null,
    consent: PENDING,
    tone: "magenta",
  }),
  office: photo({
    src: "/site/photos/office.jpg",
    alt: "The entrance of the ESN MESA office at Schellingstraße 7",
    credit: null,
    consent: "none needed – no recognisable people",
    tone: "blue",
  }),
} as const;

/** "Life at ESN MESA" on Home: a bento grid, the first one large. */
export const GALLERY: SitePhoto[] = [
  photo({ src: "/site/photos/life-1.jpg", alt: "A group of exchange students on a mountain top during an ESN MESA day trip", credit: null, consent: PENDING, tone: "cyan" }),
  photo({ src: "/site/photos/life-2.jpg", alt: "Dancing at an ESN MESA welcome party", credit: null, consent: PENDING, tone: "magenta" }),
  photo({ src: "/site/photos/life-3.jpg", alt: "Students at a long table at the International Dinner", credit: null, consent: PENDING, tone: "orange" }),
  photo({ src: "/site/photos/life-4.jpg", alt: "A city tour group in front of the Munich Frauenkirche", credit: null, consent: PENDING, tone: "blue" }),
  photo({ src: "/site/photos/life-5.jpg", alt: "Volunteers cleaning up the banks of the Isar on a social impact day", credit: null, consent: PENDING, tone: "green" }),
  photo({ src: "/site/photos/life-6.jpg", alt: "Students skiing in the Alps on an ESN MESA ski trip", credit: null, consent: PENDING, tone: "cyan" }),
  photo({ src: "/site/photos/life-7.jpg", alt: "Friends from different countries taking a selfie at a beer garden", credit: null, consent: PENDING, tone: "orange" }),
];
