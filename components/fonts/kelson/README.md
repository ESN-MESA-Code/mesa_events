# Kelson Sans (drop-in slot)

The ESN identity's heading font. It is free and part of the ESN Brand Package
(ESN Wiki), but not in this repo yet; the public website uses Lato Black for
headings until then.

To switch:

1. Put the web fonts here: `KelsonSans-Light.woff2`, `KelsonSans-Regular.woff2`,
   `KelsonSans-Bold.woff2` (convert the Brand Package's OTF/TTF with e.g.
   `woff2_compress` if needed).
2. In `components/fonts/site.ts`, uncomment `kelson` and change the marked line
   to `export const siteDisplay = kelson;` and `DISPLAY_WEIGHT` to `700`.
3. For the Open Graph images (`next/og` cannot read woff2), also add a
   `KelsonSans-Bold.woff` or `.ttf` here and point `lib/site/og.tsx` at it.
