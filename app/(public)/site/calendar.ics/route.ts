import { getPastEvents, getUpcomingEvents } from "@/lib/public-data";
import { publicSiteUrl } from "@/lib/site/config";
import { eventsIcs } from "@/lib/site/events";

// All public events to subscribe to (/calendar.ics on the public host), linked
// on the events page. Past ones too: they stay in the subscriber's calendar.
export const revalidate = 600;

export async function GET() {
  const [upcoming, past] = await Promise.all([getUpcomingEvents(), getPastEvents()]);
  return new Response(eventsIcs([...past, ...upcoming], publicSiteUrl()), {
    headers: { "Content-Type": "text/calendar; charset=utf-8", "Content-Disposition": 'inline; filename="esn-mesa-events.ics"' },
  });
}
