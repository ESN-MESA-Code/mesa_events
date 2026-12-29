// One of the member's events with its next step (round 2026-11-03 (2)):
// the card on My events, a short row on Home. Moved out of Home.
import Link from "@/components/Link";
import { berlinTime, formatCents, formatShortDate } from "@/lib/dates";
import { DateTile } from "@/components/DateTile";
import type { NextStep } from "@/lib/checklist";
import type { MyDuty, MyEvent } from "@/lib/myEventsLoad";
import { INTERNAL_KIND_LABELS, internalPath } from "@/lib/internal";
import { eventMeeting, meetingShort } from "@/lib/meeting";
import { plural } from "@/lib/plural";
import { DueLabel } from "@/components/status";
import { StepIcon } from "@/components/StepIcon";
import { cn } from "@/lib/utils";
import { EVENT_STATUS_LABELS } from "@/lib/labels";
import { Ban, MapPin, QrCode, ReceiptText } from "lucide-react";

export const STEP_TONE: Record<NextStep["kind"], string> = {
  action: "border-esn/30 bg-esn/5 text-esn-dark",
  waiting: "border-gray-200 bg-gray-50 text-gray-700",
  done: "border-emerald-200 bg-emerald-50 text-emerald-800",
};

/** Statuses worth a badge; the next step says the rest. */
const NOTEWORTHY = ["understaffed", "cancelled", "dropped"];

export function stepHref(eventId: string, step: Pick<NextStep, "tab">, from: string): string {
  return `/events/${eventId}${step.tab ? `/${step.tab}` : ""}?from=${from}`;
}

/** A helper's way in before the event (usability review #9): when, where, the Chat space. */
export function HelperInfo({ event }: { event: MyEvent["event"] }) {
  const meeting = eventMeeting(event);
  return (
    <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-gray-600" data-testid="helper-info">
      <span>
        Starts {berlinTime(event.starts_at)}
        {event.location && ` · ${event.location}`}
      </span>
      {/* Where to be first, when it is not the location (round 2026-11-02). */}
      {meeting && <span data-testid="helper-meeting">{meetingShort(meeting)}</span>}
      {event.chat_space_url ? (
        <a href={event.chat_space_url} target="_blank" rel="noopener noreferrer" className="font-medium text-esn hover:underline">
          Open the Chat space ↗
        </a>
      ) : (
        <span>{event.chat_space_requested_at ? "The Chat space is being created." : "The Chat space is created when the month's roster is confirmed."}</span>
      )}
    </p>
  );
}

const showsHelperInfo = (item: MyEvent) => item.role === "helper" && item.step.anchor === "chat-space";

/**
 * One card in a lane of My events (board since 2026-12-22; rows 2026-12-21 left a wide gap between title and step,
 * cards in a grid 2026-11-07 left holes): the day, time and role over the title, what else to know beneath, and
 * the next step as a coloured strip along the foot, the same strip for every kind of step.
 */
export function MyEventCard({ item, now, from }: { item: MyEvent; now: number; from: string }) {
  const { event, role, step, live, openClaims } = item;
  const off = event.status === "cancelled" || event.status === "dropped";
  const statusText = NOTEWORTHY.includes(event.status) ? STATUS_TEXT[event.status] : undefined;
  return (
    <li className={cn(CARD, live ? "border-esn-orange/60 ring-1 ring-esn-orange/30" : off ? "border-dashed border-gray-300" : "border-gray-200")}>
      <div className={CARD_BODY}>
        <When iso={event.starts_at} role={role} live={live} off={off}>
          {statusText && <span className={cn("font-semibold", statusText)}> · {EVENT_STATUS_LABELS[event.status]}</span>}
        </When>
        <Link href={`/events/${event.id}?from=${from}`} className={cn(TITLE, off ? "text-gray-500 line-through" : "text-gray-900")} title={event.title}>
          {event.title}
        </Link>
        {/* One detail line on every card, so the cards are one height: open receipts, else where a helper goes first, else the place. */}
        {openClaims.count > 0 ? (
          <Link href={`/events/${event.id}/hand-in?from=${from}#your-receipts`} className={cn(DETAIL, "font-medium hover:text-esn hover:underline")} data-testid="event-claims">
            <ReceiptText className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            {plural(openClaims.count, "open receipt")} · {formatCents(openClaims.cents)}
          </Link>
        ) : showsHelperInfo(item) ? (
          <HelperLine event={event} />
        ) : (
          <Place where={event.location} />
        )}
      </div>
      {/* While it runs the attendance list is the step: it takes the strip's place, so the card keeps its height. */}
      {live ? (
        <Link href={`/events/${event.id}/attendance?from=${from}`} className={cn(STRIP, "border-esn bg-esn font-semibold text-white hover:bg-esn-dark")} data-testid="happening-now">
          <QrCode className="h-4 w-4 shrink-0" aria-hidden="true" />
          Happening now – open attendance
        </Link>
      ) : (
      <Link href={stepHref(event.id, step, from)} className={cn(STRIP, "group/step", STEP_TONE[step.kind])} title={[step.label, step.dueNote].filter(Boolean).join(" – ")} data-testid="next-step">
        <StepIcon kind={step.kind} />
        {step.due ? (
          <span className="min-w-0 flex-1">
            <span className="block truncate font-medium group-hover/step:underline">{step.short ?? step.label}</span>
            {/* The date alone; what a missed deadline means is in the tooltip and on the event. */}
            <span className="block truncate text-xs">
              <DueLabel iso={step.due} now={now} className="text-xs" />
            </span>
          </span>
        ) : (
          <span className="line-clamp-2 min-w-0 flex-1 font-medium group-hover/step:underline">{step.short ?? step.label}</span>
        )}
      </Link>
      )}
    </li>
  );
}

/** The line over a card's title: the day as a word ("Sat 26 Dec"), the time, the role, and what the caller adds. */
function When({ iso, role, live, off, time, children }: { iso: string; role: "oc" | "helper"; live?: boolean; off?: boolean; time?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <p className="flex items-center gap-x-1 truncate whitespace-nowrap text-xs font-medium tabular-nums text-gray-600">
      {live ? (
        <span className="rounded bg-esn-orange px-1.5 py-0.5 text-[11px] leading-none font-bold uppercase tracking-wide text-gray-950">Now</span>
      ) : (
        <span className={cn("font-semibold", off ? "text-gray-500" : "text-gray-900")}>{formatShortDate(iso)}</span>
      )}
      <span className="truncate">
        · {time ?? berlinTime(iso)} · <span className="font-semibold text-esn">{role === "oc" ? "OC" : "Helper"}</span>
        {children}
      </span>
    </p>
  );
}

/** A card of a lane on My events, its body, its title and the step strip at its foot. */
const CARD = "flex flex-col overflow-hidden rounded-xl border bg-white shadow-sm";
const CARD_BODY = "flex-1 px-3.5 pt-3 pb-2.5";
const TITLE = "mt-0.5 block truncate font-semibold leading-snug hover:text-esn";
/** One line under the title, there even when empty. */
const DETAIL = "mt-1 flex h-4 min-w-0 items-center gap-1.5 text-xs leading-4 text-gray-600";
/** Two lines high whatever the step says: the label and its due date, or a label over two lines. */
const STRIP = "flex h-[3.25rem] items-center gap-2 border-t px-3.5 text-[13px] leading-snug";

/** The place of an event or duty on the detail line (or the empty line). */
function Place({ where }: { where: string | null | undefined }) {
  return (
    <p className={DETAIL} title={where ?? undefined}>
      {where && (
        <>
          <MapPin className="h-3.5 w-3.5 shrink-0 text-gray-400" aria-hidden="true" />
          <span className="truncate">{where}</span>
        </>
      )}
    </p>
  );
}

/** HelperInfo on one line for a card on My events: the Chat space, where to be first, the place. */
function HelperLine({ event }: { event: MyEvent["event"] }) {
  const meeting = meetingShort(eventMeeting(event));
  const text = [meeting, event.location].filter(Boolean).join(" · ");
  return (
    <p className={DETAIL} data-testid="helper-info" title={text}>
      {event.chat_space_url && (
        <a href={event.chat_space_url} target="_blank" rel="noopener noreferrer" className="shrink-0 font-medium text-esn hover:underline">
          Chat space ↗
        </a>
      )}
      {event.chat_space_url && text && <span aria-hidden="true">·</span>}
      <span className="truncate">
        {meeting && <span data-testid="helper-meeting">{meeting}</span>}
        {meeting && event.location && " · "}
        {event.location}
      </span>
    </p>
  );
}

/** Statuses Home names next to the time, in their colour. */
const STATUS_TEXT: Partial<Record<MyEvent["event"]["status"], string>> = { understaffed: "text-amber-700", cancelled: "text-red-700", dropped: "text-red-700" };

/** The status box at the foot of a Home card: always two lines high, so the boxes line up across a row. */
const HOME_STATUS = "mt-auto flex h-[3.25rem] items-center gap-2 rounded-lg border px-3 text-[13px] leading-snug";

/** One of the member's next events as a Home card (redesign 2026-11-04): time and role above the title, the next step at the foot. */
export function HomeEventCard({ item, now }: { item: MyEvent; now: number }) {
  const { event, role, step } = item;
  const off = event.status === "cancelled" || event.status === "dropped";
  const statusText = STATUS_TEXT[event.status];
  return (
    <li className="flex" data-testid="home-event">
      <div className={cn("flex w-full flex-col gap-3 rounded-xl border p-4", off ? "border-dashed border-gray-300 bg-gray-50" : "border-gray-200 bg-white")}>
        <div className="flex gap-3">
          <DateTile iso={event.starts_at} tone={off ? "muted" : "default"} />
          <div className="min-w-0 flex-1">
            {/* Wraps instead of cutting the status off ("Under-s…") on narrow cards (review 2026-12-12). */}
            <p className="text-xs font-medium tabular-nums text-gray-600">
              {berlinTime(event.starts_at)} · <span className="font-semibold text-esn">{role === "oc" ? "OC" : "Helper"}</span>
              {statusText && <span className={cn("whitespace-nowrap font-semibold", statusText)}> · {EVENT_STATUS_LABELS[event.status]}</span>}
            </p>
            <Link
              href={`/events/${event.id}?from=home`}
              className={cn("mt-0.5 line-clamp-2 min-h-[2lh] break-words font-semibold leading-snug hover:text-esn", off ? "text-gray-500 line-through" : "text-gray-900")}
              title={event.title}
            >
              {event.title}
            </Link>
          </div>
        </div>
        {showsHelperInfo(item) && <HelperInfo event={event} />}
        <Link
          href={stepHref(event.id, step, "home")}
          className={cn(HOME_STATUS, "hover:underline", off ? "border-red-200 bg-red-50 text-red-800" : STEP_TONE[step.kind])}
          title={step.label}
          data-testid="next-step"
        >
          {off ? <Ban className="h-4 w-4 shrink-0" aria-hidden="true" /> : <StepIcon kind={step.kind} />}
          <span className="line-clamp-2 min-w-0">
            <span className="font-medium">{step.label}</span>
            {step.due && (
              <>
                {" · "}
                <DueLabel iso={step.due} now={now} note={step.dueNote} />
              </>
            )}
          </span>
        </Link>
      </div>
    </li>
  );
}

/** The page of a duty, at its cash box when that is the step (the internal pages have a fixed back link). */
export const dutyHref = (d: MyDuty) => `${internalPath(d.duty.kind, d.duty.id)}${d.step.cash ? "#cash-box" : ""}`;

function DutyTime({ duty }: { duty: MyDuty["duty"] }) {
  return (
    <>
      {berlinTime(duty.starts_at)}
      {duty.ends_at && `–${berlinTime(duty.ends_at)}`}
    </>
  );
}

/** A duty at an office hour or Stammtisch (round 2026-11-03 (2)) on My events, a card like MyEventCard. */
export function MyDutyCard({ item }: { item: MyDuty }) {
  const { duty, role, step, live } = item;
  const off = duty.status === "cancelled";
  const box = (
    <>
      <StepIcon kind={step.kind} />
      <span className="line-clamp-2 min-w-0 flex-1 font-medium" title={step.label}>
        {step.short ?? step.label}
      </span>
    </>
  );
  return (
    <li className={cn(CARD, live ? "border-esn-orange/60 ring-1 ring-esn-orange/30" : off ? "border-dashed border-gray-300" : "border-gray-200")} data-testid="duty-card">
      <div className={CARD_BODY}>
        <When iso={duty.starts_at} role={role} live={live} off={off} time={<DutyTime duty={duty} />}>
          {" · "}
          {INTERNAL_KIND_LABELS[duty.kind]}
          {off && <span className="font-semibold text-red-700"> · Cancelled</span>}
        </When>
        <Link href={internalPath(duty.kind, duty.id)} className={cn(TITLE, off ? "text-gray-500 line-through" : "text-gray-900")} title={duty.title}>
          {duty.title}
        </Link>
        <Place where={duty.location} />
      </div>
      {step.cash ? (
        <Link href={dutyHref(item)} className={cn(STRIP, "hover:underline", STEP_TONE[step.kind])} data-testid="next-step">
          {box}
        </Link>
      ) : (
        <p className={cn(STRIP, STEP_TONE[step.kind])} data-testid="next-step">
          {box}
        </p>
      )}
    </li>
  );
}

/** A duty as a Home card, laid out like HomeEventCard. */
export function HomeDutyCard({ item }: { item: MyDuty }) {
  const { duty, role, step } = item;
  const off = duty.status === "cancelled";
  const status = (
    <>
      {off ? <Ban className="h-4 w-4 shrink-0" aria-hidden="true" /> : <StepIcon kind={step.kind} />}
      <span className="line-clamp-2 min-w-0 font-medium">{off ? "Cancelled" : step.label}</span>
    </>
  );
  const statusClass = cn(HOME_STATUS, off ? "border-red-200 bg-red-50 text-red-800" : STEP_TONE[step.kind]);
  return (
    <li className="flex" data-testid="duty-row">
      <div className={cn("flex w-full flex-col gap-3 rounded-xl border p-4", off ? "border-dashed border-gray-300 bg-gray-50" : "border-gray-200 bg-white")}>
        <div className="flex gap-3">
          <DateTile iso={duty.starts_at} tone={off ? "muted" : "default"} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-medium tabular-nums text-gray-600">
              <DutyTime duty={duty} /> · <span className="font-semibold text-esn">{role === "oc" ? "OC" : "Helper"}</span> · {INTERNAL_KIND_LABELS[duty.kind]}
            </p>
            <Link
              href={internalPath(duty.kind, duty.id)}
              className={cn("mt-0.5 line-clamp-2 min-h-[2lh] break-words font-semibold leading-snug hover:text-esn", off ? "text-gray-500 line-through" : "text-gray-900")}
              title={duty.title}
            >
              {duty.title}
            </Link>
          </div>
        </div>
        {step.cash && !off ? (
          <Link href={dutyHref(item)} className={cn(statusClass, "hover:underline")} title={step.label} data-testid="next-step">
            {status}
          </Link>
        ) : (
          <p className={statusClass} title={off ? "Cancelled" : step.label} data-testid="next-step">
            {status}
          </p>
        )}
      </div>
    </li>
  );
}

