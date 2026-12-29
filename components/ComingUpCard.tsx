import Link from "@/components/Link";
import { TZDate } from "@date-fns/tz";
import { format, startOfISOWeek } from "date-fns";
import { createSessionClient } from "@/lib/supabase/session";
import { berlinTime, monthOf } from "@/lib/dates";
import { TIME_ZONE } from "@/lib/env";
import { monthParam } from "@/lib/month";
import { INTERNAL_KIND_LABELS, internalPath, type InternalKind } from "@/lib/internal";
import { ArrowRight, CalendarDays } from "lucide-react";
import { EmptyState } from "@/components/ui";
import { CATEGORY_STYLE } from "@/lib/calendarStyle";
import { familyStyle } from "@/lib/appreciation/colors";
import { cn } from "@/lib/utils";

const DAY = 86_400_000;

const berlin = (iso: string | number) => new TZDate(typeof iso === "number" ? iso : Date.parse(iso), TIME_ZONE);
/** The ISO week in Berlin ("2026-45"). */
const weekKey = (iso: string | number) => format(berlin(iso), "RRRR-II");

/** "This week", "Next week", "Week of 16 Nov". */
function weekLabel(iso: string, now: number): string {
  const key = weekKey(iso);
  if (key === weekKey(now)) return "This week";
  if (key === weekKey(now + 7 * DAY)) return "Next week";
  return `Week of ${format(startOfISOWeek(berlin(iso)), "d MMM")}`;
}

/** One entry of the timeline: an ESN event or an internal event. */
interface Entry {
  id: string;
  href: string;
  title: string;
  startsAt: string;
  /** "Games & Quiz", "Internal event", "Tuesday Talk". */
  category: string;
  /** The dot's colour: a Tailwind class (internal kinds), else the category family's colour. */
  color: string;
  family?: string;
  /** The viewer's part in it ("OC", "Helper", "Signed up"). */
  role: string | null;
}

/** ESN events and internal events in the timeline, at most this many of each. */
const PER_KIND = 4;

/**
 * What comes up in MESA: Home's side panel. Since the product redesign
 * (2026-12-20) a timeline of the next three weeks grouped by week, with the
 * community's ESN events beside the internal events and meetings (before,
 * internal events only – the week's ESN events never showed on Home). Each
 * entry names its category with a coloured dot; the viewer's own part is
 * marked. Office hours stay on Volunteer. RLS shows executive board
 * meetings to the executive board only.
 */
export async function ComingUpCard({ viewerId, now }: { viewerId: string; now: number }) {
  const supabase = await createSessionClient();
  const from = new Date(now).toISOString();
  const [{ data: upcoming }, { data: mine }, { data: esn }, { data: assigned }] = await Promise.all([
    supabase
      .from("internal_events")
      .select("id, kind, title, starts_at, status")
      .gte("starts_at", from)
      .lte("starts_at", new Date(now + 30 * DAY).toISOString())
      .eq("status", "scheduled")
      .neq("kind", "office_hour")
      .order("starts_at")
      .limit(18),
    supabase.from("internal_event_people").select("internal_event_id, role").eq("profile_id", viewerId),
    supabase
      .from("events")
      .select("id, title, starts_at, event_categories(name, family)")
      .gte("starts_at", from)
      .lte("starts_at", new Date(now + 21 * DAY).toISOString())
      .in("status", ["scheduled", "confirmed", "understaffed"])
      .eq("source", "platform")
      .order("starts_at")
      .limit(PER_KIND),
    supabase.from("assignments").select("event_id, role").eq("profile_id", viewerId).eq("status", "active"),
  ]);
  const myRole = new Map((mine ?? []).map((p) => [p.internal_event_id, p.role]));
  const myEvent = new Map((assigned ?? []).map((a) => [a.event_id, a.role as string]));
  const entries: Entry[] = [
    // The member's own duties are under My events (round 2026-11-03 (2)).
    ...(upcoming ?? [])
      .filter((e) => !["oc", "helper"].includes(myRole.get(e.id) ?? ""))
      .slice(0, PER_KIND)
      .map((e) => {
        const kind = INTERNAL_KIND_LABELS[e.kind as InternalKind];
        const style = CATEGORY_STYLE[(e.kind in CATEGORY_STYLE ? e.kind : "internal") as keyof typeof CATEGORY_STYLE];
        return {
          id: e.id,
          href: internalPath(e.kind as InternalKind, e.id),
          title: e.title,
          startsAt: e.starts_at,
          category: kind,
          color: style.dot,
          role: myRole.get(e.id) ? "Signed up" : null,
        };
      }),
    ...(esn ?? []).map((e) => {
      const cat = e.event_categories as unknown as { name: string; family: string } | null;
      const role = myEvent.get(e.id);
      return {
        id: e.id,
        href: `/events/${e.id}?from=home`,
        title: e.title,
        startsAt: e.starts_at,
        category: cat?.name ?? "ESN event",
        color: "",
        family: cat?.family,
        role: role === "oc" ? "You're OC" : role ? "You're helping" : null,
      };
    }),
  ].sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  const weeks: { label: string; items: Entry[] }[] = [];
  for (const item of entries) {
    const label = weekLabel(item.startsAt, now);
    const last = weeks.at(-1);
    if (last && last.label === label) last.items.push(item);
    else weeks.push({ label, items: [item] });
  }
  return (
    <section aria-labelledby="coming-up-title" className="rounded-2xl border border-gray-200 bg-white p-5 shadow-card sm:p-6" data-testid="home-internal">
      <div className="mb-4 flex items-center">
        <h2 id="coming-up-title" className="text-lg font-bold tracking-tight text-gray-900">
          Coming up in MESA
        </h2>
        <Link
          href={`/calendar?month=${monthParam(monthOf(new Date(now).toISOString()))}`}
          className="group ml-auto inline-flex items-center gap-1 rounded-md text-sm font-semibold text-esn hover:text-esn-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          Calendar
          <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
        </Link>
      </div>
      {!weeks.length ? (
        <EmptyState icon={CalendarDays} title="A quiet few weeks">
          Nothing planned in the next weeks yet.
        </EmptyState>
      ) : (
        <div className="space-y-5" data-testid="home-internal-next">
          {weeks.map((w) => (
            <div key={w.label}>
              <h3 className="mb-2 text-[11px] font-bold uppercase tracking-wider text-gray-500">{w.label}</h3>
              {/* A vertical timeline: a line down the left, a dot in the category's colour per entry. */}
              <ol className="relative ml-1.5 border-l border-gray-200">
                {w.items.map((e) => {
                  const day = berlin(e.startsAt);
                  const showKind = !e.title.toLowerCase().includes(e.category.toLowerCase());
                  return (
                    <li key={e.id} className="relative pb-1 pl-5 last:pb-0">
                      <span
                        className={cn("absolute -left-[5px] top-3 h-2.5 w-2.5 rounded-full ring-4 ring-white", e.color)}
                        style={e.color ? undefined : { backgroundColor: familyStyle(e.family).color }}
                        aria-hidden="true"
                      />
                      <Link href={e.href} className="-mx-2 block rounded-lg px-2 py-1.5 transition-colors hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                        <span className="sr-only">{format(day, "EEEE d MMMM")}, </span>
                        <span className="block text-xs tabular-nums text-gray-500" aria-hidden="true">
                          <span className="font-semibold text-gray-700">{format(day, "EEE d MMM")}</span> · {berlinTime(e.startsAt)}
                        </span>
                        <span className="block truncate text-sm font-semibold text-gray-900" title={e.title}>
                          {e.title}
                        </span>
                        <span className="block truncate text-xs text-gray-500">
                          {showKind && e.category}
                          {e.role && (
                            <span className="font-semibold text-emerald-700">
                              {showKind && " · "}✓ {e.role}
                            </span>
                          )}
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ol>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
