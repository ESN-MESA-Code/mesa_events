import { CheckCircle2, Sprout } from "lucide-react";
import { membershipProgress, type MyMembership } from "@/lib/duties";
import { cn } from "@/lib/utils";

/**
 * A newbie's way to membership this semester (round 2026-12-19): ESN events
 * as OC or helper, and an office hour or Stammtisch duty – with bars, like
 * the reliability figures. Members see nothing.
 */
export function MembershipCheck({ m, semester, compact = false }: { m: MyMembership; semester: string; compact?: boolean }) {
  if (!m.newbie) return null;
  const p = membershipProgress(m);
  const bar = (n: number, of: number) => (
    <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-fuchsia-100" aria-hidden="true">
      <span className={cn("block h-full rounded-full", n >= of ? "bg-emerald-500" : "bg-fuchsia-500")} style={{ width: `${Math.min(100, (n / Math.max(of, 1)) * 100)}%` }} />
    </span>
  );
  return (
    <section
      aria-label="Your way to membership"
      className={cn("rounded-2xl border p-4 shadow-sm", p.met ? "border-emerald-200 bg-emerald-50" : "border-fuchsia-200 bg-fuchsia-50/60")}
      data-testid="membership-check"
    >
      <p className={cn("flex items-center gap-2 text-sm font-semibold", p.met ? "text-emerald-900" : "text-fuchsia-900")}>
        {p.met ? <CheckCircle2 className="size-4" aria-hidden="true" /> : <Sprout className="size-4" aria-hidden="true" />}
        {p.met ? `Done for ${semester} – HR can enrol you as a member.` : `Your way to membership (${semester})`}
      </p>
      {!compact || !p.met ? (
        <div className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
          <div>
            <span className="flex justify-between text-gray-700">
              <span>ESN events as OC or helper</span>
              <span className="font-semibold tabular-nums">
                {Math.min(m.events, m.eventsNeeded)}/{m.eventsNeeded}
              </span>
            </span>
            {bar(m.events, m.eventsNeeded)}
          </div>
          <div>
            <span className="flex justify-between text-gray-700">
              <span>Office hour or Stammtisch helper</span>
              <span className="font-semibold tabular-nums">
                {Math.min(m.duties, m.dutiesNeeded)}/{m.dutiesNeeded}
              </span>
            </span>
            {bar(m.duties, m.dutiesNeeded)}
          </div>
        </div>
      ) : null}
      {!p.met && (
        <p className="mt-2 text-xs text-gray-600">
          {[p.eventsLeft && `${p.eventsLeft} more ${p.eventsLeft === 1 ? "event" : "events"}`, p.dutiesLeft && `${p.dutiesLeft} office hour or Stammtisch`].filter(Boolean).join(" and ")} to go. Counted once the date took place.
        </p>
      )}
    </section>
  );
}
