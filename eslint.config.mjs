import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

// The public website's boundary (docs/website/02-public-website-design.md,
// Architecture): its pages, components and content read data only through
// lib/public-data (anon client, site_* views). No session or admin clients,
// no server actions, no internal loaders or components.
const PUBLIC_SITE_BOUNDARY = {
  "no-restricted-imports": [
    "error",
    {
      paths: [
        { name: "@supabase/ssr", message: "The public website has no session: use @/lib/public-data." },
        { name: "next/headers", message: "Public pages are static (ISR): no request headers or cookies." },
      ],
      patterns: [
        {
          // The Constellation and the Quilt are shared with show mode: their pure layout code only, never the loaders.
          // The description template: pure text rules.
          group: [
            "@/lib/*", "!@/lib/public-data", "!@/lib/site", "!@/lib/site/*", "!@/lib/utils",
            "!@/lib/together", "@/lib/together/*", "!@/lib/together/sky", "!@/lib/together/quilt", "!@/lib/together/random",
            "!@/lib/appreciation", "@/lib/appreciation/*", "!@/lib/appreciation/colors",
            "!@/lib/description", "@/lib/description/*", "!@/lib/description/template",
          ],
          message: "Public pages may only use @/lib/public-data, @/lib/site/* and @/lib/utils – internal data access stays in the app.",
        },
        {
          group: [
            "@/app/*", "@/components/*", "!@/components/site", "!@/components/fonts",
            "!@/components/together", "@/components/together/*", "!@/components/together/SkyView", "!@/components/together/QuiltView", "!@/components/together/Legend", "!@/components/together/together.module.css",
          ],
          message: "Public pages may only use the website's own components (@/components/site/*).",
        },
        {
          group: ["@/components/fonts/*", "!@/components/fonts/site"],
          message: "The website's fonts are @/components/fonts/site.",
        },
        {
          group: ["**/lib/supabase/*", "**/lib/actions/*", "**/app/actions/*", "**/app/(internal)/**"],
          message: "Internal data access is off limits for the public website: use @/lib/public-data.",
        },
      ],
    },
  ],
};

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    files: ["app/(public)/**", "components/site/**", "lib/public-data/**", "lib/site/**", "content/site/**"],
    rules: PUBLIC_SITE_BOUNDARY,
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    ".next-staging/**",
    ".next-e2e/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    "playwright-report/**",
    "test-results/**",
  ]),
]);

export default eslintConfig;
