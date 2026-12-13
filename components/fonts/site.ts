// Fonts of the public website, self-hosted (no request to Google): the ESN
// identity's Lato for body text (@fontsource/lato, npm) and Kelson Sans for
// headings. Kelson Sans is not in the repo yet: headings use Lato Black
// until then. To switch, drop the woff2 files into components/fonts/kelson/
// (see components/fonts/kelson/README.md) and change the one line marked
// below to `export const siteDisplay = kelson;`.
import localFont from "next/font/local";

export const lato = localFont({
  src: [
    { path: "../../node_modules/@fontsource/lato/files/lato-latin-400-normal.woff2", weight: "400", style: "normal" },
    { path: "../../node_modules/@fontsource/lato/files/lato-latin-700-normal.woff2", weight: "700", style: "normal" },
    { path: "../../node_modules/@fontsource/lato/files/lato-latin-900-normal.woff2", weight: "900", style: "normal" },
  ],
  display: "swap",
  variable: "--font-site-body",
  fallback: ["Helvetica Neue", "Arial", "sans-serif"],
});

const latoDisplay = localFont({
  src: [{ path: "../../node_modules/@fontsource/lato/files/lato-latin-900-normal.woff2", weight: "900", style: "normal" }],
  display: "swap",
  variable: "--font-site-display",
  fallback: ["Helvetica Neue", "Arial", "sans-serif"],
});

// Kelson Sans (ESN Brand Package), once its files are in components/fonts/kelson/:
// const kelson = localFont({
//   src: [
//     { path: "./kelson/KelsonSans-Light.woff2", weight: "300", style: "normal" },
//     { path: "./kelson/KelsonSans-Regular.woff2", weight: "400", style: "normal" },
//     { path: "./kelson/KelsonSans-Bold.woff2", weight: "700", style: "normal" },
//   ],
//   display: "swap",
//   variable: "--font-site-display",
//   fallback: ["Lato", "Helvetica Neue", "Arial", "sans-serif"],
// });

/** Headings and display type. ↓ The one line to change for Kelson Sans. */
export const siteDisplay = latoDisplay;

/**
 * Weight of display type: 900 for the Lato Black stand-in. Kelson Sans Bold
 * is 700 – set it here together with the line above.
 */
export const DISPLAY_WEIGHT = 900;
