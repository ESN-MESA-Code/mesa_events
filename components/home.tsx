// Home's building blocks. Redesign 2026-11-04 (design canvas "MESA Home
// Redesign"), rebuilt in the product redesign 2026-12-20
// (docs/AUDIT-2026-12-20-redesign.md): the "happening now" hero, the
// priority rows, the volunteer opportunities, the team cards and the
// section headings.
import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { ArrowRight, ChevronRight, Clock, MapPin, QrCode, Users } from "lucide-react";
import { berlinTime, dueUrgency, formatShortDate } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { buttonVariants } from "@/components/ui";

const DAY = 86_400_000;

/** Colours of a deadline: red within 24 hours or past, amber within 48, else ESN blue. */
const URGENCY_TONE = {
  urgent: "bg-red-50 text-red-700",
  soon: "bg-warning-soft text-amber-800",
  later: "bg-esn/[0.06] text-esn",
} as const;

/** A card's heading row: title, optional count and note, an optional link at the end. */
export function SectionHeader({ id, title, count, note, link, icon: Icon }: { id: string; title: string; count?: number; note?: string; link?: { href: string; label: string }; icon?: LucideIcon }) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <h2 id={id} className="flex items-center gap-2 text-lg font-bold tracking-tight text-gray-900">
        {Icon && <Icon className="h-[18px] w-[18px] text-gray-400" aria-hidden="true" />}
        {title}
        {!!count && (
          <span className="inline-flex h-[22px] min-w-[22px] items-center justify-center rounded-full bg-esn px-1.5 text-xs font-bold tabular-nums text-white">{count}</span>
        )}
      </h2>
      {note && <span className="text-sm text-gray-500">{note}</span>}
      {link && (
        <Link href={link.href} className="group ml-auto inline-flex items-center gap-1 rounded-md text-sm font-semibold text-esn hover:text-esn-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          {link.label}
          <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
        </Link>
      )}
    </div>
  );
}

/** "Overdue", "Due today", "Due tomorrow", "Due in 4 days", "Due 3 Jan": the deadline as a chip, tinted by urgency. */
export function DeadlineChip({ iso, now, className }: { iso: string; now: number; className?: string }) {
  const urgency = dueUrgency(iso, now);
  const left = Date.parse(iso) - now;
  const days = Math.ceil(left / DAY);
  const text = left < 0 ? "Overdue" : left < DAY ? "Due within 24 h" : days <= 7 ? `Due in ${days} days` : `Due ${formatShortDate(iso).split(" ").slice(1).join(" ")}`;
  return (
    <span className={cn("inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold", URGENCY_TONE[urgency], className)} data-testid="deadline-chip">
      <Clock className="h-3 w-3" aria-hidden="true" />
      {text}
    </span>
  );
}

/**
 * One priority: the whole row is the link. An icon tinted by the deadline,
 * what to do and its detail, the deadline as a chip, and the action. A
 * `featured` row (the open volunteer form) stands out with a tinted band and
 * a filled button; a `soft` one (the sugar invitation) is quieter and marked
 * optional.
 */
export function TodoRow({
  href,
  icon: Icon,
  title,
  detail,
  due,
  now,
  cta,
  testId,
  linkTestId,
  variant = "default",
}: {
  href: string;
  icon: LucideIcon;
  title: React.ReactNode;
  detail: React.ReactNode;
  due?: string | null;
  now: number;
  /** The action's label ("Fill in the form"); every row has one ("Open" by default). */
  cta?: string;
  testId: string;
  linkTestId?: string;
  variant?: "default" | "featured" | "soft";
}) {
  const tone = due ? dueUrgency(due, now) : "later";
  const featured = variant === "featured";
  const soft = variant === "soft";
  return (
    <li className="border-t border-gray-100 first:border-t-0" data-testid={testId}>
      <Link
        href={href}
        className={cn(
          "group relative flex items-start gap-3.5 px-5 py-4 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:items-center sm:px-6",
          featured ? "bg-gradient-to-r from-esn/[0.05] to-transparent hover:from-esn/[0.08]" : "hover:bg-gray-50",
          soft && "py-3"
        )}
        data-testid={linkTestId}
      >
        {featured && <span className="absolute inset-y-3 left-0 w-1 rounded-r-full bg-esn" aria-hidden="true" />}
        <span
          className={cn(
            "flex shrink-0 items-center justify-center rounded-xl",
            soft ? "h-9 w-9 bg-fuchsia-50 text-fuchsia-600" : featured ? "h-11 w-11 bg-esn text-white shadow-sm shadow-esn/30" : cn("h-10 w-10", URGENCY_TONE[tone])
          )}
          aria-hidden="true"
        >
          <Icon className={soft ? "h-[18px] w-[18px]" : "h-5 w-5"} />
        </span>
        <span className="min-w-0 flex-1">
          <span className={cn("block font-semibold leading-snug text-gray-900", soft && "text-[15px] font-medium text-gray-800")}>{title}</span>
          <span className={cn("mt-0.5 block text-sm text-gray-500", soft && "text-[13px]")}>{detail}</span>
          {(due || soft) && (
            <span className="mt-2 flex flex-wrap gap-1.5 sm:hidden">
              {due && <DeadlineChip iso={due} now={now} />}
              {soft && <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-500">Optional</span>}
            </span>
          )}
        </span>
        {due && <DeadlineChip iso={due} now={now} className="hidden sm:inline-flex" />}
        {soft ? (
          <span className="hidden shrink-0 rounded-full bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-500 sm:inline-flex">Optional</span>
        ) : (
          <span className={cn(buttonVariants({ variant: featured ? "default" : "secondary", size: "sm" }), "hidden shrink-0 sm:inline-flex")}>{cta ?? "Open"}</span>
        )}
        <ChevronRight className={cn("h-5 w-5 shrink-0 self-center text-gray-300 transition-transform group-hover:translate-x-0.5 group-hover:text-gray-400", !soft && "sm:hidden")} aria-hidden="true" />
      </Link>
    </li>
  );
}

/** The orange dot that pulses (not with reduced motion). */
function LiveDot() {
  return (
    <span className="relative flex h-2.5 w-2.5" aria-hidden="true">
      <span className="absolute inline-flex h-full w-full rounded-full bg-esn-orange opacity-75 motion-safe:animate-ping" />
      <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-esn-orange" />
    </span>
  );
}

/** An event happening now, or a duty on now: its own card above everything else. */
export function LiveCard({
  label,
  title,
  titleHref,
  titleTestId,
  stepLabel,
  primary,
  secondary,
  testId,
}: {
  label: string;
  title: string;
  titleHref: string;
  titleTestId: string;
  stepLabel: string;
  primary?: { href: string; label: string; testId?: string };
  secondary?: { href: string; label: string };
  testId: string;
}) {
  return (
    <section className="flex flex-wrap items-center gap-4 rounded-2xl border border-esn-orange/30 bg-gradient-to-r from-orange-50 to-white p-5 shadow-card sm:p-6" data-testid={testId}>
      <span className="hidden h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-esn-orange text-white shadow-sm shadow-esn-orange/30 sm:flex" aria-hidden="true">
        <QrCode className="h-6 w-6" />
      </span>
      <div className="min-w-56 flex-1">
        <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-orange-800">
          <LiveDot />
          {label}
        </p>
        <h2 className="mt-0.5 text-xl font-bold tracking-tight text-gray-900">
          <Link href={titleHref} className="hover:underline" data-testid={titleTestId}>
            {title}
          </Link>
        </h2>
        <p className="text-sm text-gray-600">Next step: {stepLabel}</p>
      </div>
      {(primary || secondary) && (
        <div className="flex w-full flex-wrap gap-2 sm:w-auto">
          {primary && (
            <Link href={primary.href} className={cn(buttonVariants({ size: "lg" }), "w-full sm:w-auto")} data-testid={primary.testId}>
              {primary.label}
            </Link>
          )}
          {secondary && (
            <Link href={secondary.href} className={cn(buttonVariants({ variant: "outline", size: "lg" }), "w-full sm:w-auto")}>
              {secondary.label}
            </Link>
          )}
        </div>
      )}
    </section>
  );
}

/** The fixed part next to a date tile: one line above (time, role…), a two-line title below. */
export function TileHeading({ overline, children }: { overline: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="min-w-0 flex-1">
      <p className="truncate text-xs font-medium tabular-nums text-gray-600">{overline}</p>
      <div className="mt-0.5 line-clamp-2 min-h-[2lh] break-words font-semibold leading-snug text-gray-900">{children}</div>
    </div>
  );
}

/**
 * A volunteer opportunity: a date block tinted in the category's colour,
 * the title, time and place, how many people are still needed, and the way
 * to its page to claim the slot (or to the duty board to sign up). The whole
 * row is clickable; the button is the visible action.
 */
export function SlotCard({
  title,
  startsAt,
  need,
  href,
  kind,
  location,
  category,
  color = "#303783",
  cta = { short: "Claim", long: "View and claim" },
}: {
  title: string;
  startsAt: string;
  need: string;
  href: string;
  /** What it is, when not an ESN event ("Office hour", "Stammtisch"). */
  kind?: string;
  location?: string | null;
  /** The event's category ("🎲 Games & Quiz"). */
  category?: string | null;
  /** The category's colour, for the date block and the accent. */
  color?: string;
  cta?: { short: string; long: string };
}) {
  const [weekday, day, month] = formatShortDate(startsAt).split(" ");
  return (
    <li className="group relative flex items-center gap-4 px-5 py-3.5 transition-colors hover:bg-gray-50 sm:px-6">
      <span
        className="flex w-12 shrink-0 flex-col items-center rounded-xl py-1.5 leading-tight"
        style={{ backgroundColor: `color-mix(in srgb, ${color} 12%, white)`, color: `color-mix(in srgb, ${color} 70%, #171B2C)` }}
        aria-hidden="true"
      >
        <span className="text-[10px] font-bold uppercase tracking-wide">{month}</span>
        <span className="text-lg font-bold tabular-nums">{day}</span>
        <span className="text-[10px] font-medium opacity-80">{weekday}</span>
      </span>
      <span className="min-w-0 flex-1">
        {/* The title's link covers the row (one link per row for screen readers; the button repeats it visually). */}
        <Link href={href} className="block truncate font-semibold text-gray-900 after:absolute after:inset-0 after:content-[''] focus-visible:outline-none group-focus-within:text-esn" title={title}>
          {title}
        </Link>
        {/* One line: time, place (cut to fit), the category on wide screens. */}
        <span className="mt-0.5 flex min-w-0 items-center gap-x-3 overflow-hidden whitespace-nowrap text-[13px] text-gray-500">
          <span className="inline-flex shrink-0 items-center gap-1 tabular-nums">
            <Clock className="h-3.5 w-3.5 text-gray-400" aria-hidden="true" />
            <span className="sr-only">{formatShortDate(startsAt)}, </span>
            {berlinTime(startsAt)}
          </span>
          {location && (
            <span className="inline-flex min-w-0 items-center gap-1" title={location}>
              <MapPin className="h-3.5 w-3.5 shrink-0 text-gray-400" aria-hidden="true" />
              <span className="truncate">{location.split(",")[0]}</span>
            </span>
          )}
          {(category || kind) && <span className="hidden shrink-0 xl:inline">{category ?? kind}</span>}
        </span>
      </span>
      <span className="hidden shrink-0 items-center gap-1 rounded-full bg-warning-soft px-2.5 py-1 text-xs font-semibold text-amber-800 sm:inline-flex">
        <Users className="h-3.5 w-3.5" aria-hidden="true" />
        {need.replace(/^Needs /, "")}
      </span>
      <span className="sr-only">{need}</span>
      <span className={cn(buttonVariants({ variant: "secondary", size: "sm" }), "relative shrink-0 group-hover:bg-esn group-hover:text-white")} aria-hidden="true">
        <span className="sm:hidden">{cta.short}</span>
        <span className="hidden sm:inline">{cta.long}</span>
      </span>
    </li>
  );
}

export type QueueTone = "red" | "amber" | "blue";

/** A team's figure on Home: "Claims to check · 3". */
export interface QueueFigure {
  label: string;
  value: number;
  tone?: QueueTone;
  href?: string;
  /** A line under the label (the late month's step). */
  note?: string;
}

/** What waits in one team, as Home shows it. */
export interface TeamQueue {
  key: string;
  title: string;
  /** The team's colour (a Tailwind background class). */
  dot: string;
  href: string;
  testId: string;
  figures: QueueFigure[];
}

/** The items waiting: the sum of the figures. */
export function queueTotal(q: TeamQueue): number {
  return q.figures.reduce((n, f) => n + f.value, 0);
}

const FIGURE_TONE: Record<QueueTone, string> = { blue: "text-esn", amber: "text-amber-700", red: "text-red-700" };
const STATUS = {
  red: { dot: "bg-red-500", chip: "bg-red-50 text-red-700", label: "Needs attention" },
  amber: { dot: "bg-amber-500", chip: "bg-warning-soft text-amber-800", label: "Waiting" },
  blue: { dot: "bg-esn-secondary", chip: "bg-esn/[0.06] text-esn", label: "To review" },
} as const;

/** The most pressing tone among a team's figures. */
function queueTone(q: TeamQueue): QueueTone {
  const tones = q.figures.filter((f) => f.value > 0).map((f) => f.tone ?? "blue");
  return tones.includes("red") ? "red" : tones.includes("amber") ? "amber" : "blue";
}

/**
 * One team on Home: its colour, name, a status chip with the number of
 * items waiting (red when something is late), then what waits, each a link
 * to where it is done. Nothing waiting: the team is left out (a
 * calmer Home, round 2026-12-19).
 */
export function TeamCard({ queue }: { queue: TeamQueue }) {
  const shown = queue.figures.filter((f) => f.value > 0);
  if (!shown.length) return null;
  const total = queueTotal(queue);
  const tone = queueTone(queue);
  return (
    <div className="px-5 py-4 sm:px-6" data-testid={queue.testId} data-queue>
      <div className="flex items-center gap-2.5">
        <span className={cn("h-2.5 w-2.5 shrink-0 rounded-full ring-4", queue.dot, "ring-gray-100")} aria-hidden="true" />
        <h3 className="font-semibold text-gray-900">{queue.title}</h3>
        <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-semibold", STATUS[tone].chip)}>
          <span className={cn("h-1.5 w-1.5 rounded-full", STATUS[tone].dot)} aria-hidden="true" />
          {total} {STATUS[tone].label.toLowerCase()}
        </span>
        <Link href={queue.href} className="ml-auto inline-flex items-center gap-0.5 rounded-md text-sm font-semibold text-esn hover:text-esn-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" aria-label={`Open ${queue.title}`}>
          Open
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>
      <ul className="mt-2 space-y-0.5 pl-3">
        {shown.map((f) => {
          const body = (
            <>
              <span className="min-w-0 flex-1 truncate">{f.label}</span>
              <span className={cn("pl-3 font-bold tabular-nums", FIGURE_TONE[f.tone ?? "blue"])}>{f.value}</span>
            </>
          );
          const row = "flex items-center rounded-lg px-2 py-1.5 text-sm text-gray-700";
          return (
            <li key={f.label}>
              {f.href ? (
                <Link href={f.href} className={cn(row, "transition-colors hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring")}>
                  {body}
                </Link>
              ) : (
                <p className={row}>{body}</p>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
