import type { Metadata } from "next";
import Link from "@/components/Link";
import { CalendarPlus } from "lucide-react";
import { createSessionClient, getViewer } from "@/lib/supabase/session";
import { nowMs } from "@/lib/dates";
import { sectionEvents } from "@/lib/myEvents";
import { itemStep, itemTimed, loadMyDuties, loadMyEvents, myItems, type MyItem } from "@/lib/myEventsLoad";
import { buttonVariants, PageHeader } from "@/components/ui";
import { cn } from "@/lib/utils";
import { MyDutyCard, MyEventCard } from "@/components/MyEventCard";

export const metadata: Metadata = { title: "My events" };

const LANES: Array<{ id: "todo" | "upcoming" | "finish"; title: string; hint: string }> = [
  { id: "todo", title: "To do", hint: "The next step is yours" },
  { id: "upcoming", title: "Coming up", hint: "Nothing to do right now" },
  { id: "finish", title: "To finish", hint: "Over – hand-in or cash box open" },
];

// The member's own events and nothing else (round 2026-11-03 (2)): each
// with its next step, by what is to do – their ESN events and their duties
// at office hours and Stammtisch. Reimbursements have their own page in the
// navigation; the volunteer form is on Volunteer. Redesign 2026-12-22: a board
// – To do, Coming up and To finish as three lanes side by side, so the whole
// picture fits one screen (stacked sections of rows, 2026-12-21, left a wide
// gap in each row and needed scrolling); Today across the top, Done folded.
export default async function MePage() {
  const viewer = (await getViewer())!;
  const supabase = await createSessionClient();
  const now = nowMs();
  const [events, duties] = await Promise.all([loadMyEvents(supabase, viewer.id, now), loadMyDuties(supabase, viewer.id, now)]);
  const items = myItems(events, duties);
  const sections = sectionEvents(items, itemTimed, itemStep, now);

  return (
    <>
      <PageHeader title="My events" description="Where you are OC or helper – events, office hours and Stammtisch – and what's next for each." />
      <div className="space-y-5">
        {!items.length && (
          <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-gray-300 bg-white px-6 py-10 text-center">
            <CalendarPlus className="h-8 w-8 text-gray-300" aria-hidden="true" />
            <p className="font-semibold text-gray-900">Nothing planned yet</p>
            <p className="max-w-md text-sm text-gray-600">Volunteer when the next form opens, or claim an open slot on Home.</p>
            <Link href="/" className={buttonVariants({ variant: "outline" })}>
              See open slots on Home
            </Link>
          </div>
        )}
        {sections.today.length > 0 && (
          <section aria-labelledby="my-today-heading" className="rounded-2xl border border-esn-orange/40 bg-esn-orange/[0.06] p-3 sm:p-4">
            <LaneHeader id="my-today-heading" title="Today" count={sections.today.length} tone="today" />
            <ul className={cn(GRID, "mt-3")} data-testid="my-today">
              {sections.today.map((x) => (
                <Item key={x.key} x={x} now={now} />
              ))}
            </ul>
          </section>
        )}
        {items.length > 0 && (
          <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-3">
            {LANES.map((l) => {
              const list = sections[l.id];
              return (
                <section key={l.id} aria-labelledby={`my-${l.id}-heading`} className={cn("rounded-2xl bg-gray-100 p-2.5", !list.length && "hidden lg:block")}>
                  <LaneHeader id={`my-${l.id}-heading`} title={l.title} count={list.length} hint={l.hint} />
                  {list.length ? (
                    <ul className="mt-2.5 space-y-2" data-testid={`my-${l.id}`}>
                      {list.map((x) => (
                        <Item key={x.key} x={x} now={now} />
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-2.5 rounded-xl border border-dashed border-gray-300 px-3 py-4 text-center text-sm text-gray-500">Nothing here</p>
                  )}
                </section>
              );
            })}
          </div>
        )}
        {sections.done.length > 0 && (
          <details className="group rounded-2xl bg-gray-100 p-2.5" data-testid="my-done">
            <summary className="flex cursor-pointer list-none items-center gap-2 px-1.5 py-1 [&::-webkit-details-marker]:hidden">
              <span className="text-sm font-bold text-gray-900">Done</span>
              <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-gray-300 px-1.5 text-xs font-bold tabular-nums text-gray-700">{sections.done.length}</span>
              <span className="ml-auto text-sm font-semibold text-esn group-open:hidden">Show</span>
              <span className="ml-auto hidden text-sm font-semibold text-gray-500 group-open:inline">Hide</span>
            </summary>
            <ul className={cn(GRID, "mt-2.5")}>
              {sections.done.map((x) => (
                <Item key={x.key} x={x} now={now} />
              ))}
            </ul>
          </details>
        )}
      </div>
    </>
  );
}

/** Today's and Done's cards: in columns as wide as a lane, so a card looks the same wherever it is. */
const GRID = "grid grid-cols-1 items-start gap-2 sm:grid-cols-2 lg:grid-cols-3";

function LaneHeader({ id, title, count, hint, tone }: { id: string; title: string; count: number; hint?: string; tone?: "today" }) {
  return (
    <div className="flex flex-wrap items-baseline gap-x-2 px-1.5 pt-0.5">
      <h2 id={id} className="flex items-center gap-1.5 text-sm font-bold text-gray-900">
        {title}
        <span className={cn("inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-xs font-bold tabular-nums", tone === "today" ? "bg-esn-orange text-gray-950" : count ? "bg-esn text-white" : "bg-gray-300 text-gray-600")}>{count}</span>
      </h2>
      {hint && <span className="text-xs text-gray-500">{hint}</span>}
    </div>
  );
}

function Item({ x, now }: { x: MyItem; now: number }) {
  return x.type === "event" ? <MyEventCard item={x.item} now={now} from="me" /> : <MyDutyCard item={x.item} />;
}
