import Link from "next/link";
import { ArrowRight, TriangleAlert } from "lucide-react";
import { formatCents, formatDate } from "@/lib/dates";
import { ACCOUNT_LABELS, type Money } from "@/lib/financeMoney";
import { plural } from "@/lib/plural";
import { cn } from "@/lib/utils";

function Part({ label, cents, sign, strong, children, testId }: { label: string; cents: number; sign?: "−" | "="; strong?: boolean; children: React.ReactNode; testId: string }) {
  return (
    <div className={cn("relative min-w-0 p-5", strong && "bg-esn/5")} data-testid={testId}>
      {sign && (
        <span
          aria-hidden="true"
          className="absolute -top-4 left-5 z-10 flex h-8 w-8 items-center justify-center rounded-full border border-gray-200 bg-white text-lg font-semibold text-gray-500 md:-left-4 md:top-8"
        >
          {sign}
        </span>
      )}
      <h2 className="text-sm font-medium text-gray-600">{label}</h2>
      <p className={cn("mt-1 text-3xl font-bold tabular-nums", strong ? (cents < 0 ? "text-red-700" : "text-esn") : "text-gray-900")}>{formatCents(cents)}</p>
      <div className="mt-3 text-sm text-gray-600">{children}</div>
    </div>
  );
}

const Row = ({ label, value, sub }: { label: string; value: string; sub?: string }) => (
  <li className="flex items-baseline justify-between gap-3 py-0.5">
    <span className="min-w-0">
      {label}
      {sub && <span className="block text-xs text-gray-400">{sub}</span>}
    </span>
    <span className="shrink-0 tabular-nums text-gray-900">{value}</span>
  </li>
);

/** "Actual money − already promised = planned balance" (lib/financeMoney.ts), for the overview and the planned balance page. */
export function MoneySum({ m, more }: { m: Money; more?: boolean }) {
  const promised = [
    { label: "Open claims", cents: m.sums.claims, sub: m.claims.length ? plural(m.claims.length, "claim") : undefined },
    { label: "Planned for events", cents: m.sums.events, sub: "trips, pre-approvals, event budgets" },
    { label: "Set aside in the budget", cents: m.sums.aside },
    { label: "Paid, not on a statement yet", cents: m.sums.onTheWay },
  ].filter((r) => r.cents > 0);
  return (
    <section aria-label="Money" className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm" data-testid="money">
      {m.bankUnknown && (
        <p className="flex items-center gap-2 border-b border-amber-200 bg-amber-50 px-5 py-2.5 text-sm text-amber-900">
          <TriangleAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            The bank balance is not known yet, so these sums leave the bank account out.{" "}
            <Link href="/team/finance/import?from=bank" className="font-medium underline">
              Import a bank statement
            </Link>{" "}
            or{" "}
            <Link href="/team/finance/planned#note" className="font-medium underline">
              note the balance
            </Link>
            .
          </span>
        </p>
      )}
      <div className="grid divide-y divide-gray-200 md:grid-cols-3 md:divide-x md:divide-y-0">
        <Part label="Actual money" cents={m.actual} testId="money-actual">
          <ul>
            {m.accounts.map((a) => (
              <Row key={a.account} label={ACCOUNT_LABELS[a.account]} value={a.cents === null ? "not known" : formatCents(a.cents)} sub={a.upTo ? `as of ${formatDate(a.upTo)}` : undefined} />
            ))}
            <Row label="Cash boxes" value={formatCents(m.sums.cash)} />
          </ul>
        </Part>
        <Part label="Already promised" cents={m.promised} sign="−" testId="money-promised">
          {promised.length ? (
            <ul>
              {promised.map((r) => (
                <Row key={r.label} label={r.label} value={formatCents(r.cents)} sub={r.sub} />
              ))}
            </ul>
          ) : (
            <p>No open claims and nothing planned.</p>
          )}
        </Part>
        <Part label="Planned balance" cents={m.planned} sign="=" strong testId="money-planned">
          <p>
            {m.planned < 0
              ? "More is promised than MESA has. Check the plans, or wait for income before spending more."
              : "What is left when everything promised has been paid. Income that is only expected is not counted."}
          </p>
          {more && (
            <Link href="/team/finance/planned" className="mt-3 inline-flex items-center gap-1 font-medium text-esn hover:underline">
              What is in it <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          )}
        </Part>
      </div>
    </section>
  );
}
