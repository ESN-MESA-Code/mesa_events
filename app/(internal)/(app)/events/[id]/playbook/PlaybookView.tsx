import Link from "@/components/Link";
import { ChevronRight, CircleCheck, CircleSlash, Lightbulb, Package, Phone, PiggyBank, StickyNote, RefreshCw, ThumbsDown, ThumbsUp, Timer, Users } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { formatCents } from "@/lib/dates";
import { plural } from "@/lib/plural";
import { announcedDaysBefore, hasFacts, leadLabel, VERDICTS, type EarlierRun, type PlaybookFacts, type Verdict } from "@/lib/playbook";
import { cn } from "@/lib/utils";

const VERDICT_TONE: Record<Verdict, { cls: string; icon: LucideIcon }> = {
  again: { cls: "bg-emerald-50 text-emerald-800 ring-emerald-200", icon: CircleCheck },
  changes: { cls: "bg-amber-50 text-amber-900 ring-amber-200", icon: RefreshCw },
  not_again: { cls: "bg-red-50 text-red-700 ring-red-200", icon: CircleSlash },
};

export function VerdictBadge({ verdict }: { verdict: Verdict }) {
  const t = VERDICT_TONE[verdict];
  const Icon = t.icon;
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset", t.cls)} data-testid="verdict">
      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
      {VERDICTS.find((v) => v.value === verdict)!.short}
    </span>
  );
}

/** What the app knows about a run, as small figures. */
export function FactsStrip({ facts, startsAt, title, compact = false }: { facts: PlaybookFacts; startsAt: string; title?: string; compact?: boolean }) {
  const announced = announcedDaysBefore(facts, startsAt);
  const people = facts.headcount ?? (facts.signed_in || null);
  const items: { label: string; value: string; hint?: string }[] = [
    {
      label: "Participants",
      value: people !== null ? String(people) : "–",
      hint: facts.capacity ? `of ${facts.capacity} places` : facts.headcount === null && facts.signed_in ? "signed in, list not signed off" : undefined,
    },
    {
      label: "Team",
      value: `${facts.ocs + facts.helpers}`,
      hint: `${plural(facts.helpers, "helper")} of ${facts.helpers_needed} planned${facts.dropped_out ? ` · ${facts.dropped_out} dropped out` : ""}`,
    },
    {
      label: "Rating",
      value: facts.rating !== null ? `${facts.rating.toFixed(1)} / 5` : "–",
      hint: facts.feedback_count ? plural(facts.feedback_count, "response") : "no feedback",
    },
    {
      label: "Spent",
      value: formatCents(facts.spent_cents),
      hint: facts.purchases.length ? plural(facts.purchases.length, "receipt") : "no receipts",
    },
    { label: "Announced", value: announced !== null ? `${announced} days` : "–", hint: announced !== null ? "before the event" : "description not posted" },
  ];
  return (
    <section aria-label={title ?? "Facts"} className={cn("@container", !compact && "rounded-2xl border border-gray-200 bg-white p-5 shadow-card sm:p-6")} data-testid="facts">
      {title && (
        <div className="mb-3">
          <h2 className="font-semibold text-gray-900">{title}</h2>
          <p className="text-xs text-gray-500">From the attendance list, the team, feedback and receipts.</p>
        </div>
      )}
      <dl className={cn("grid gap-2", compact ? "grid-cols-2 @xl:grid-cols-5" : "grid-cols-2 @lg:grid-cols-3 @3xl:grid-cols-5")}>
        {items.map((i) => (
          <div key={i.label} className="rounded-xl bg-gray-50 px-3 py-2">
            <dt className="text-xs font-medium text-gray-500">{i.label}</dt>
            <dd className="text-lg font-bold tabular-nums leading-tight text-gray-900">{i.value}</dd>
            {i.hint && <dd className="text-xs text-gray-500">{i.hint}</dd>}
          </div>
        ))}
      </dl>
    </section>
  );
}

function Note({ icon: Icon, title, text, tone = "gray", small = false }: { icon: LucideIcon; title: string; text: string; tone?: "gray" | "green" | "red" | "blue"; small?: boolean }) {
  if (!text.trim()) return null;
  const tones = { gray: "text-gray-400", green: "text-emerald-600", red: "text-red-600", blue: "text-esn" };
  return (
    <div>
      <p className="flex items-center gap-1.5 text-xs font-semibold text-gray-500">
        <Icon className={cn("h-3.5 w-3.5", tones[tone])} aria-hidden="true" />
        {title}
      </p>
      <p className={cn("mt-1 whitespace-pre-line break-words", small ? "text-sm text-gray-700" : "text-sm text-gray-900")}>{text}</p>
    </div>
  );
}

/**
 * One run's playbook, read-only. The lessons first – "Do this next time" set
 * apart, then what went well and wrong – then what is good to know, quieter;
 * the run's lists folded (they come in with "Take over the lists") unless
 * `listsOpen`; then its numbers.
 */
export function RunCard({
  run,
  heading,
  highlight = false,
  bare = false,
  eventHref,
  testId,
  listsOpen = false,
}: {
  run: EarlierRun;
  heading?: string;
  highlight?: boolean;
  bare?: boolean;
  eventHref?: string;
  testId?: string;
  listsOpen?: boolean;
}) {
  const p = run.playbook;
  const d = run.debrief;
  const hasLists = p.prep.length > 0 || p.materials.length > 0;
  const goodToKnow = !!d && (d.helpers_recommended !== null || !!d.contacts.trim() || !!d.money_note.trim());
  const lists = hasLists && (
    <div className="grid gap-5 @xl:grid-cols-2">
      {p.prep.length > 0 && (
        <div>
          <p className="flex items-center gap-1.5 text-xs font-semibold text-gray-500">
            <Timer className="h-3.5 w-3.5 text-esn" aria-hidden="true" />
            Prep tasks
          </p>
          <ul className="mt-1.5 space-y-1 text-sm">
            {p.prep.map((s, i) => (
              <li key={i} className="flex gap-2">
                <span className="w-28 shrink-0 text-xs leading-5 text-gray-500">{leadLabel(s.lead_days)}</span>
                <span className="text-gray-900">{s.task}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {p.materials.length > 0 && (
        <div>
          <p className="flex items-center gap-1.5 text-xs font-semibold text-gray-500">
            <Package className="h-3.5 w-3.5 text-esn" aria-hidden="true" />
            Things to bring
          </p>
          <ul className="mt-1.5 space-y-1 text-sm">
            {p.materials.map((m, i) => (
              <li key={i} className="text-gray-900">
                {m.qty && <span className="font-semibold tabular-nums">{m.qty}× </span>}
                {m.name}
                {m.note && <span className="text-gray-500"> – {m.note}</span>}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
  const body = (
    <div className="@container space-y-5">
      {d?.recommendations.trim() && (
        <div className="rounded-xl bg-esn/[0.05] px-4 py-3 ring-1 ring-inset ring-esn/10" data-testid="next-time">
          <p className="flex items-center gap-1.5 text-xs font-semibold text-esn">
            <Lightbulb className="h-3.5 w-3.5" aria-hidden="true" />
            Do this next time
          </p>
          <p className="mt-1 whitespace-pre-line break-words text-[15px] leading-relaxed text-gray-900">{d.recommendations}</p>
        </div>
      )}
      {d && (d.went_well.trim() || d.went_wrong.trim()) && (
        <div className="grid gap-5 @xl:grid-cols-2">
          <Note icon={ThumbsUp} title="What went well" text={d.went_well} tone="green" />
          <Note icon={ThumbsDown} title="What could be better" text={d.went_wrong} tone="red" />
        </div>
      )}
      {goodToKnow && (
        <div className="grid gap-4 border-t border-gray-100 pt-4 text-sm @xl:grid-cols-3" data-testid="good-to-know">
          {d!.helpers_recommended !== null && <Note icon={Users} title="Team size" text={`${plural(d!.helpers_recommended, "helper")} plus the OC`} small />}
          <Note icon={Phone} title="Contacts & bookings" text={d!.contacts} small />
          <Note icon={PiggyBank} title="Money" text={d!.money_note} small />
        </div>
      )}
      {p.notes && <Note icon={StickyNote} title="Notes" text={p.notes} />}
      {lists &&
        (listsOpen || !d ? (
          lists
        ) : (
          <details className="group border-t border-gray-100 pt-4" data-testid="run-lists">
            <summary className="flex cursor-pointer list-none items-center gap-1.5 text-sm font-medium text-gray-700 hover:text-esn [&::-webkit-details-marker]:hidden">
              <ChevronRight className="h-4 w-4 text-gray-400 transition-transform group-open:rotate-90" aria-hidden="true" />
              Previous checklist
              <span className="font-normal text-gray-500">
                · {plural(p.prep.length, "step")}, {plural(p.materials.length, "item")}
              </span>
            </summary>
            <div className="mt-3">{lists}</div>
          </details>
        ))}
      {run.facts && hasFacts(run.facts) && <FactsStrip facts={run.facts} startsAt={run.startsAt} compact />}
    </div>
  );
  if (bare) return <>{body}{eventHref && <Link href={eventHref} className="mt-3 inline-flex min-h-11 items-center text-sm font-medium text-esn">Open event →</Link>}</>;
  return (
    <section
      aria-label={heading ?? run.title}
      className={cn("rounded-2xl border bg-white p-5 shadow-card sm:p-6", highlight ? "border-esn/30 ring-1 ring-esn/10" : "border-gray-200")}
      data-testid={testId}
    >
      <div className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <h2 className="font-semibold text-gray-900">{heading ?? run.title}</h2>
        {d?.verdict && <VerdictBadge verdict={d.verdict} />}
        {eventHref && (
          <Link href={eventHref} className="ml-auto text-sm font-medium text-esn hover:underline">
            Open that event →
          </Link>
        )}
      </div>
      {body}
    </section>
  );
}
