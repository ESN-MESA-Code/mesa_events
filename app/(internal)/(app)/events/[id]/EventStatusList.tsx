import Link from "@/components/Link";
import { ArrowRight, ChevronRight, ListChecks } from "lucide-react";
import { Panel } from "@/components/Panel";
import { StepIcon } from "@/components/StepIcon";
import { cn } from "@/lib/utils";

export type StatusState = "done" | "todo" | "late" | "later";

export interface StatusRow {
  key: string;
  label: string;
  state: StatusState;
  /** The status in a few words ("with Comms", "€ 10.00 · approved"). */
  detail?: string;
  href: string;
  /** Another site (pretix): opens in a new tab. */
  external?: boolean;
}

export interface StatusGroup {
  title: string;
  rows: StatusRow[];
}

/**
 * Where the event stands, as a to-do list (overhaul 2026-12-20): one line per
 * part – done, to do, late or later – with a few words of status and a link to
 * where it is done. It replaced the pricing, rooms and "published on" panels:
 * the details are on their tabs, the overview only says how things stand.
 */
export function EventStatusList({ groups, next }: { groups: StatusGroup[]; /** What the viewer does next, or waits for. */ next?: { label: string; href: string; waiting: boolean; due?: string } | null }) {
  const rows = groups.flatMap((g) => g.rows);
  const done = rows.filter((r) => r.state === "done").length;
  return (
    <Panel
      title="Status"
      icon={ListChecks}
      testId="event-status-list"
      aside={
        <span className={cn("text-sm tabular-nums", done === rows.length ? "text-emerald-700" : "text-gray-600")}>
          <span className="font-semibold">
            {done}/{rows.length}
          </span>{" "}
          done
        </span>
      }
    >
      {next && (
        <Link href={next.href} className="group mb-4 flex items-center gap-3 rounded-xl bg-esn/5 px-4 py-3 text-sm hover:bg-esn/10" data-testid="overview-next-step">
          <span className="min-w-0 flex-1">
            <span className="block text-xs font-semibold text-esn">{next.waiting ? "Right now" : "Your next step"}</span>
            <span className="font-medium text-gray-900">{next.label}</span>
            {next.due && <span className="text-gray-600"> · due {next.due}</span>}
          </span>
          <ArrowRight className="h-4 w-4 shrink-0 text-esn" aria-hidden="true" />
        </Link>
      )}
      <div className="-mt-1 space-y-4">
        {groups
          .filter((g) => g.rows.length > 0)
          .map((g) => (
            <section key={g.title} aria-label={g.title}>
              <h3 className="mb-0.5 text-[11px] font-bold uppercase tracking-wider text-gray-400">{g.title}</h3>
              <ul>
                {g.rows.map((r) => {
                  const inner = (
                    <>
                      <StepIcon kind={r.state} />
                      <span className={cn("shrink-0 grow font-medium", r.state === "later" ? "text-gray-500" : "text-gray-900")}>{r.label}</span>
                      {r.detail && (
                        <span className={cn("min-w-0 text-right text-xs sm:truncate", r.state === "late" ? "font-semibold text-red-700" : "text-gray-500")} title={r.detail}>
                          {r.detail}
                        </span>
                      )}
                      <ChevronRight className="h-4 w-4 shrink-0 text-gray-300 group-hover:text-esn" aria-hidden="true" />
                    </>
                  );
                  const cls = "group -mx-2 flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-sm hover:bg-gray-50";
                  return (
                    <li key={r.key} id={r.key === "budget" ? "budget" : undefined} className="scroll-mt-4" data-testid={`status-${r.key}`} data-state={r.state}>
                      {r.external ? (
                        <a href={r.href} target="_blank" rel="noopener noreferrer" className={cls}>
                          {inner}
                        </a>
                      ) : (
                        <Link href={r.href} className={cls}>
                          {inner}
                        </Link>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
      </div>
    </Panel>
  );
}
