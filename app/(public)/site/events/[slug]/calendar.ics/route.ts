import { getEvent } from "@/lib/public-data";
import { publicSiteUrl } from "@/lib/site/config";
import { eventIcs } from "@/lib/site/events";

// Add to calendar: the event as an .ics file (/events/<slug>/calendar.ics on the public host).
export const revalidate = 600;

export async function GET(_req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const event = await getEvent(slug);
  if (!event) return new Response("Not found", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  return new Response(eventIcs(event, `${publicSiteUrl()}/events/${event.slug}`), {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="${event.slug}.ics"`,
    },
  });
}
