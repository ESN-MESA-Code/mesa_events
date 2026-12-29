import { daysOf } from "@/lib/month";
import type { OtherEvent, PlanContext, PlanEvent } from "./EventPanels";

/** Everything on the calendar that takes place, with the days it takes. */
export const calendarEntries = (events: PlanEvent[], others: OtherEvent[]): PlanContext["entries"] =>
  [...events.filter((e) => e.status !== "cancelled"), ...others].map((e) => ({ id: e.id, title: e.title, start: e.start, days: daysOf(e.start, e.end) }));
