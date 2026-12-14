// Links of the participant feedback flow (server).
import { publicSiteHosts, publicSiteUrl, sitePreviewEnabled } from "@/lib/site/config";

type Env = Record<string, string | undefined>;

/**
 * "You're all caught up" → the upcoming events on the public website:
 * <PUBLIC_SITE_URL or the first PUBLIC_SITE_HOSTS entry>/events; without a
 * public host the app's own preview (/site/events) where it is on; else null
 * (no public events page to link to).
 */
export function upcomingEventsUrl(env: Env = process.env): string | null {
  if ((env.PUBLIC_SITE_URL ?? "").trim() || publicSiteHosts(env).length) return `${publicSiteUrl(env)}/events`;
  if (sitePreviewEnabled(env)) return "/site/events";
  return null;
}
