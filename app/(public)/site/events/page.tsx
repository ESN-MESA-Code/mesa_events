import type { Metadata } from "next";
import { EventsList } from "@/components/site/EventsList";
import { EVENTS_PAGE } from "@/content/site/pages";
import { getPastEvents, getSemesterStats, getUpcomingEvents } from "@/lib/public-data";
import { pageMetadata } from "@/lib/site/metadata";

export const revalidate = 600;

const description = "Parties, trips, culture, sports and social events for international students in Munich – open to everyone.";

export const metadata: Metadata = pageMetadata({ title: EVENTS_PAGE.title, description, path: "/events" });

export default async function EventsPage() {
  const [upcoming, past, stats] = await Promise.all([getUpcomingEvents(), getPastEvents(), getSemesterStats()]);
  return <EventsList upcoming={upcoming} past={past} stats={stats} filter={{ family: null, free: false }} />;
}
