// Configuration of the public website (docs/website/DEPLOY.md). Pure: reads
// only the environment object it is given, so proxy.ts, the pages and the
// unit tests share it.

type Env = Record<string, string | undefined>;

/** Hostnames (lowercase, no port) that answer with the public website: PUBLIC_SITE_HOSTS, comma separated. */
export function publicSiteHosts(env: Env = process.env): string[] {
  return (env.PUBLIC_SITE_HOSTS ?? "")
    .split(",")
    .map((h) => h.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/[:/].*$/, ""))
    .filter(Boolean);
}

/**
 * Canonical origin of the public website (links in metadata, sitemap, OG
 * images): PUBLIC_SITE_URL, else https://<first PUBLIC_SITE_HOSTS entry>,
 * else the current site's address.
 */
export function publicSiteUrl(env: Env = process.env): string {
  const explicit = (env.PUBLIC_SITE_URL ?? "").trim().replace(/\/+$/, "");
  if (explicit) return explicit;
  const [first] = publicSiteHosts(env);
  if (first) return first.endsWith(".localhost") || first === "localhost" ? `http://${first}` : `https://${first}`;
  return "https://mesa.esn-germany.de";
}

/** The internal app's address (Members login, Feedback): APP_BASE_URL. */
export function appUrl(env: Env = process.env): string {
  return (env.APP_BASE_URL || "http://localhost:3000").replace(/\/+$/, "");
}

/**
 * Whether the app host also serves the site under /site/… (a preview before
 * the public domain points here). On by default outside production builds;
 * in production only with PUBLIC_SITE_PREVIEW=on.
 */
export function sitePreviewEnabled(env: Env = process.env): boolean {
  const v = (env.PUBLIC_SITE_PREVIEW ?? "").trim().toLowerCase();
  if (v === "on" || v === "1" || v === "true") return true;
  if (v === "off" || v === "0" || v === "false") return false;
  return env.NODE_ENV !== "production" || env.NEXT_PUBLIC_APP_ENV === "staging";
}
