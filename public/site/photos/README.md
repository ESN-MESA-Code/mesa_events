# Website photos (drop-in folder)

Photos for the public website. Each slot in `content/site/photos.ts` names a
file here; put a photo in with exactly that name and the slot shows it at the
next build (or within one revalidation, 10–15 minutes, on a running server
that reads this folder). Until then the page shows a flat ESN colour field
of the same shape.

| File | Where | Shape |
| --- | --- | --- |
| `hero.jpg` | Home, full-bleed hero (Dark Blue overlay, LCP image) | wide, ≥ 2400 px |
| `esncard.webp` | /esncard banner, Home tile | the sample card, shown whole (`whole: true`) |
| `get-involved.jpg` | /get-involved banner (green overlay), Home tile | 21:9 / 4:3 crop |
| `about.jpg` | /about banner (Dark Blue overlay), Home welcome | 21:9, 4:5 crop |
| `together.jpg` | /together banner (magenta overlay) | 21:9 / 4:3 crop |
| `office.jpg` | /contact banner | 21:9 / 4:3 crop |
| `munich.jpg` | /faq banner, Home "Your first weeks" tile | wide |
| `life-1.jpg` … | Home, "Life at ESN MESA" grid (original colours); only files that exist are shown | any, cropped to fit |

**In place (2026-12-19):** `hero`, `get-involved`, `together`, `about`, `munich`,
`life-1` … `life-4` – the photos of the section's previous website
(mesa.esn-germany.de, files on ESN Germany's Directus). They are only about
1200 px wide, so full-width banners are slightly soft on large screens:
larger originals from the photo drive would be better. `esncard` (2026-12-26)
is the sample card with the mascot. Still missing: `office.jpg`.

Rules:

- **Consent first.** Only photos whose recognisable people agreed to be on the
  public website. Note whose consent covers it in the slot's `consent` field.
  (Open question: who collects and keeps photo consent.)
- **Alt text.** Rewrite the slot's `alt` so it describes the photo you put in
  (the current texts describe the intended motif). It may not be empty.
- **Credit and focus.** Set `credit` (photographer) and, if the subject is not
  centred, `focus: { x, y }` in percent.
- JPEG or WebP, long side 2400 px is plenty, under ~1 MB: Next.js serves AVIF /
  WebP in the right size and generates the blur placeholder itself.
- Event photos do not go here: they are the events' cover images
  (`site_events.cover_image_url`, Supabase storage).
