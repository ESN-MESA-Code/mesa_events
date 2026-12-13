import { getEvent } from "@/lib/public-data";
import { dateBlock, familyColour, FAMILY_LABEL, time } from "@/lib/site/format";
import { OG_SIZE, ogImage } from "@/lib/site/og";

// The event's link preview (WhatsApp, Instagram, …): title, date, category
// colour and the section logo. No organiser names.
export const alt = "ESN MESA München event";
export const size = OG_SIZE;
export const contentType = "image/png";
export const revalidate = 600;

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const event = await getEvent((await params).slug);
  if (!event) return ogImage({ title: "ESN MESA München", kicker: "Events", bg: "#2E3192", fg: "#FFFFFF" });
  const c = familyColour(event.family);
  const d = dateBlock(event.startsAt);
  return ogImage({
    title: event.title,
    kicker: `${d.weekday} ${d.day} ${d.month} · ${time(event.startsAt)}${event.family ? ` · ${FAMILY_LABEL[event.family]}` : ""}`,
    footer: event.status === "cancelled" ? "Cancelled" : (event.location ?? "Munich"),
    bg: c.bg,
    // Large bold type: white on dark blue and magenta, black on the rest.
    fg: c.fg,
  });
}
