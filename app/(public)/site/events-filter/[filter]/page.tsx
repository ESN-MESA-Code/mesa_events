import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { EventsList } from "@/components/site/EventsList";
import { EVENTS_PAGE } from "@/content/site/pages";
import { getPastEvents, getSemesterStats, getUpcomingEvents } from "@/lib/public-data";
import { FAMILY_LABEL } from "@/lib/site/format";
import { allEventsFilterKeys, parseEventsFilterKey } from "@/lib/site/hostRouting";
import { pageMetadata } from "@/lib/site/metadata";

// The filtered events list: /events?family=party&free=1 on the public host
// is answered by this page (proxy.ts), one static page per filter – the
// filters work without JavaScript and the list stays statically generated.

export const revalidate = 600;
export const dynamicParams = false;

export function generateStaticParams() {
  return allEventsFilterKeys().map((filter) => ({ filter }));
}

export async function generateMetadata({ params }: { params: Promise<{ filter: string }> }): Promise<Metadata> {
  const { family, free } = parseEventsFilterKey((await params).filter);
  const label = [family ? FAMILY_LABEL[family] : null, free ? "free" : null].filter(Boolean).join(", ");
  // One indexable list: the filtered views point at /events.
  return pageMetadata({ title: label ? `${EVENTS_PAGE.title}: ${label}` : EVENTS_PAGE.title, description: EVENTS_PAGE.lead, path: "/events", index: false });
}

export default async function FilteredEventsPage({ params }: { params: Promise<{ filter: string }> }) {
  const key = (await params).filter;
  if (!allEventsFilterKeys().includes(key)) notFound();
  const [upcoming, past, stats] = await Promise.all([getUpcomingEvents(), getPastEvents(), getSemesterStats()]);
  return <EventsList upcoming={upcoming} past={past} stats={stats} filter={parseEventsFilterKey(key)} />;
}
