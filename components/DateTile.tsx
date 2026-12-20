// An event's day as a small calendar leaf: My events, Home, Ideas, Volunteer.
import { eventDays, formatShortDate } from "@/lib/dates";
import { cn } from "@/lib/utils";

export const TILE_TONE = {
  default: "bg-esn/5 text-esn-dark",
  live: "bg-esn-orange/10 text-esn-orange",
  /** An open slot to claim (Home). */
  open: "bg-sky-50 text-sky-800",
  /** Cancelled or dropped. */
  muted: "bg-gray-100 text-gray-500",
};

/**
 * An event's day as a small calendar leaf ("Nov / 3 / Tue"). With an end on a
 * later day it shows the span (round 2026-12-20): "Jan / 20–22 / Wed–Fri",
 * "Jan–Feb / 30–1 / Sat–Mon" across a month.
 */
export function DateTile({ iso, endIso, live, tone = "default", className }: { iso: string; endIso?: string | null; live?: boolean; tone?: keyof typeof TILE_TONE; className?: string }) {
  const [weekday, day, month] = formatShortDate(iso).split(" ");
  const span = endIso && eventDays(iso, endIso) > 1 ? formatShortDate(endIso).split(" ") : null;
  return (
    <div
      className={cn("flex shrink-0 flex-col items-center self-start rounded-lg py-1.5 leading-tight", span ? "min-w-14 px-1.5" : "w-12", TILE_TONE[live ? "live" : tone], className)}
      aria-hidden="true"
      data-testid={span ? "date-tile-span" : undefined}
    >
      <span className="text-[10px] font-semibold uppercase tracking-wide opacity-80">{span && span[2] !== month ? `${month}–${span[2]}` : month}</span>
      <span className={cn("font-bold tabular-nums", span ? "text-base" : "text-lg")}>{span ? `${day}–${span[1]}` : day}</span>
      <span className="text-[10px] text-gray-500">{span ? `${weekday}–${span[0]}` : weekday}</span>
    </div>
  );
}
