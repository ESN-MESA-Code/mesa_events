import type { MetadataRoute } from "next";
import { getUpcomingEvents } from "@/lib/public-data";
import { publicSiteUrl } from "@/lib/site/config";

// /sitemap.xml of the public host: the pages and upcoming events, not /together.
export const revalidate = 900;

const PAGES = ["", "/events", "/esncard", "/partners", "/get-involved", "/about", "/contact", "/faq", "/impressum", "/datenschutz", "/satzung"];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = publicSiteUrl();
  const events = await getUpcomingEvents();
  return [
    ...PAGES.map((p) => ({ url: `${base}${p}`, changeFrequency: p === "/events" || p === "" ? ("daily" as const) : ("monthly" as const), priority: p === "" ? 1 : p === "/events" ? 0.9 : 0.5 })),
    ...events.filter((e) => e.status === "upcoming").map((e) => ({ url: `${base}/events/${e.slug}`, lastModified: e.updatedAt ?? undefined, changeFrequency: "daily" as const, priority: 0.8 })),
  ];
}
