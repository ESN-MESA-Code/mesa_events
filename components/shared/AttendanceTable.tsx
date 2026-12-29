"use client";

import { useMemo, useState } from "react";
import Link from "@/components/Link";
import { Download } from "lucide-react";
import { Button, Card } from "@/components/ui";
import { formatShortDate } from "@/lib/dates";
import { cn } from "@/lib/utils";

export interface AttendanceRow {
  event_id: string;
  title: string;
  starts_at: string;
  event_type: string;
  signins: number;
  answers: Record<string, Record<string, number>>;
}

/** The answers MESA reports for funding, in the order of the attendance form. */
const COLUMNS: Array<{ q: string; a: string; label: string; group: string }> = [
  { q: "university", a: "LMU", label: "LMU", group: "University" },
  { q: "university", a: "TUM", label: "TUM", group: "University" },
  { q: "university", a: "Other", label: "Other", group: "University" },
  { q: "exchange_program", a: "Erasmus+", label: "Erasmus+", group: "Programme" },
  { q: "exchange_program", a: "LMUexchange", label: "LMUexch.", group: "Programme" },
  { q: "exchange_program", a: "Full-time degree", label: "Degree", group: "Programme" },
  { q: "exchange_program", a: "Other", label: "Other", group: "Programme" },
  { q: "esn_card", a: "yes", label: "Yes", group: "ESNcard" },
  { q: "esn_card", a: "no", label: "No", group: "ESNcard" },
];

const count = (r: AttendanceRow, q: string, a: string) => r.answers[q]?.[a] ?? 0;
/** Older lists let people skip a question ("not_given"); counted apart. */
const notGiven = (r: AttendanceRow) => Object.values(r.answers).reduce((s, x) => Math.max(s, x["not_given"] ?? 0), 0);

function nationalities(rows: AttendanceRow[]): Array<[string, number]> {
  const m = new Map<string, number>();
  for (const r of rows) for (const [k, n] of Object.entries(r.answers.nationality ?? {})) if (k !== "not_given") m.set(k, (m.get(k) ?? 0) + n);
  return [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

const csvCell = (v: string | number) => {
  const s = String(v);
  return /^[=+\-@]/.test(s) ? `'${s}` : /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/**
 * Per event: who signed in and the counted answers (university, programme,
 * ESNcard, nationalities), with totals for the period and a CSV for funding
 * applications. Counts only – the names stay on the event's list.
 */
export function AttendanceTable({ rows, period }: { rows: AttendanceRow[]; period: string }) {
  const [query, setQuery] = useState("");
  const shown = useMemo(() => rows.filter((r) => !query.trim() || r.title.toLowerCase().includes(query.trim().toLowerCase())), [rows, query]);
  const total = (q: string, a: string) => shown.reduce((s, r) => s + count(r, q, a), 0);
  const signins = shown.reduce((s, r) => s + r.signins, 0);
  const nats = nationalities(shown);

  const download = () => {
    const head = ["Date", "Event", "Type", "Signed in", ...COLUMNS.map((c) => `${c.group}: ${c.label}`), "Not answered (older lists)", "Nationalities"];
    const lines = shown.map((r) => [
      r.starts_at.slice(0, 10),
      r.title,
      r.event_type,
      r.signins,
      ...COLUMNS.map((c) => count(r, c.q, c.a)),
      notGiven(r),
      nationalities([r])
        .map(([k, n]) => `${k} ${n}`)
        .join("; "),
    ]);
    const csv = [head, ...lines].map((l) => l.map(csvCell).join(",")).join("\r\n") + "\r\n";
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    a.download = `mesa-attendance-${period.replace(/[^\w]+/g, "-")}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4" data-testid="attendance-totals">
        <Stat label="Events with a list" value={shown.length} />
        <Stat label="Sign-ins" value={signins} />
        <Stat label="Erasmus+" value={total("exchange_program", "Erasmus+")} sub={signins ? `${Math.round((total("exchange_program", "Erasmus+") / signins) * 100)} % of sign-ins` : undefined} />
        <Stat label="Nationalities" value={nats.length} sub={nats.slice(0, 3).map(([k]) => k).join(", ")} />
      </div>
      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 border-b border-gray-100 px-4 py-3">
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search an event"
            aria-label="Search events"
            className="h-9 w-full rounded-md border border-gray-300 bg-white px-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring sm:w-64"
          />
          <Button type="button" size="sm" variant="outline" className="ml-auto" onClick={download} disabled={!shown.length}>
            <Download className="mr-1.5 size-4" aria-hidden="true" />
            CSV for funding
          </Button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm" data-testid="attendance-table">
            <thead className="border-b border-gray-200 text-xs text-gray-500">
              <tr>
                <th rowSpan={2} className="px-3 py-2 text-left font-medium">
                  Event
                </th>
                <th rowSpan={2} className="px-3 py-2 text-right font-medium">
                  Signed in
                </th>
                {["University", "Programme", "ESNcard"].map((g) => (
                  <th key={g} colSpan={COLUMNS.filter((c) => c.group === g).length} className="border-l border-gray-100 px-3 pt-2 text-center font-medium">
                    {g}
                  </th>
                ))}
              </tr>
              <tr>
                {COLUMNS.map((c, i) => (
                  <th key={`${c.q}-${c.a}`} className={cn("px-2 pb-2 text-right font-normal", (i === 0 || COLUMNS[i - 1].group !== c.group) && "border-l border-gray-100")}>
                    {c.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {shown.map((r) => (
                <tr key={r.event_id} className="hover:bg-gray-50/60">
                  <td className="px-3 py-2">
                    <Link href={`/events/${r.event_id}/attendance`} className="font-medium text-gray-900 hover:text-esn">
                      {r.title}
                    </Link>
                    <span className="block text-xs text-gray-500">
                      {formatShortDate(r.starts_at)}
                      {notGiven(r) > 0 && ` · ${notGiven(r)} without answers (older list)`}
                    </span>
                  </td>
                  <td className="px-3 py-2 text-right font-semibold tabular-nums">{r.signins}</td>
                  {COLUMNS.map((c, i) => (
                    <td key={`${c.q}-${c.a}`} className={cn("px-2 py-2 text-right tabular-nums", (i === 0 || COLUMNS[i - 1].group !== c.group) && "border-l border-gray-100", !count(r, c.q, c.a) && "text-gray-400")}>
                      {count(r, c.q, c.a)}
                    </td>
                  ))}
                </tr>
              ))}
              {!shown.length && (
                <tr>
                  <td colSpan={COLUMNS.length + 2} className="px-3 py-8 text-center text-gray-500">
                    No closed attendance lists in this period.
                  </td>
                </tr>
              )}
            </tbody>
            {shown.length > 1 && (
              <tfoot className="border-t border-gray-200 bg-gray-50 text-xs font-semibold text-gray-700">
                <tr>
                  <td className="px-3 py-2">Together</td>
                  <td className="px-3 py-2 text-right tabular-nums">{signins}</td>
                  {COLUMNS.map((c, i) => (
                    <td key={`${c.q}-${c.a}`} className={cn("px-2 py-2 text-right tabular-nums", (i === 0 || COLUMNS[i - 1].group !== c.group) && "border-l border-gray-100")}>
                      {total(c.q, c.a)}
                    </td>
                  ))}
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </Card>
      {nats.length > 0 && (
        <Card className="p-4">
          <h3 className="mb-2 text-sm font-semibold text-gray-700">Nationalities in the period</h3>
          <p className="text-sm text-gray-700" data-testid="attendance-nationalities">
            {nats.map(([k, n]) => `${k} ${n}`).join(" · ")}
          </p>
        </Card>
      )}
    </div>
  );
}

function Stat({ label, value, sub }: { label: string; value: React.ReactNode; sub?: string }) {
  return (
    <div className="rounded-2xl border border-gray-200 bg-white px-4 py-3 shadow-sm">
      <span className="block truncate text-xs font-medium text-gray-500">{label}</span>
      <span className="mt-1 block text-2xl font-bold tabular-nums text-gray-900">{value}</span>
      {sub && <span className="mt-0.5 block truncate text-xs text-gray-500">{sub}</span>}
    </div>
  );
}
