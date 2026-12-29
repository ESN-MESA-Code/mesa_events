"use client";

import { useOptimistic } from "react";
import { Coffee, Beer, UserPlus } from "lucide-react";
import { Badge, Button } from "@/components/ui";
import { useAction } from "@/components/ActionButton";
import { takeDuty, dropDuty } from "@/app/actions/duties";
import { DateTile } from "@/components/DateTile";
import { berlinTime } from "@/lib/dates";
import { DUTY_DROP_HOURS, dutyActions, dutyGaps, type DutySlot } from "@/lib/duties";
import { cn } from "@/lib/utils";

/**
 * The coming office hours and Stammtisch with their open slots (round
 * 2026-12-19): members put themselves down as OC or helper – instead of HR
 * asking around every week. Newbies help (never OC). Dropping out works up
 * to 48 hours before; later, HR finds someone.
 */
export function DutyBoard({ slots: saved, me, newbie, now }: { slots: DutySlot[]; me: string; newbie: boolean; now: number }) {
  const { run, pending, error, confirm } = useAction();
  // Shown at once; it goes back when the server refuses (someone was faster).
  const [slots, show] = useOptimistic(saved, (list, x: { id: string; duty: "oc" | "helper" | null }) =>
    list.map((s) => {
      if (s.id !== x.id) return s;
      const others = (p: { id: string }) => p.id !== me;
      const mine = [{ id: me, name: "You" }];
      return { ...s, oc: [...s.oc.filter(others), ...(x.duty === "oc" ? mine : [])], helpers: [...s.helpers.filter(others), ...(x.duty === "helper" ? mine : [])] };
    })
  );
  if (!slots.length) return <p className="text-sm text-gray-600">No office hour or Stammtisch planned in the next weeks yet.</p>;
  return (
    <div className="space-y-2">
      {error && <p className="text-sm text-red-700" role="alert">{error}</p>}
      <ul className="divide-y divide-gray-100 overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm" data-testid="duty-board">
        {slots.map((s) => {
          const a = dutyActions(s, me, newbie, now);
          const gaps = dutyGaps(s);
          const Icon = s.kind === "office_hour" ? Coffee : Beer;
          return (
            <li key={s.id} className={cn("flex flex-wrap items-center gap-3 px-4 py-3", a.mine && "bg-esn/5")} data-testid={`duty-${s.id}`}>
              <DateTile iso={s.startsAt} />
              <div className="min-w-44 flex-1">
                <p className="flex items-center gap-1.5 text-xs text-gray-600">
                  <Icon className="size-3.5 shrink-0" aria-hidden="true" />
                  {berlinTime(s.startsAt)}
                  {s.location && ` · ${s.location}`}
                </p>
                <p className="font-semibold text-gray-900">{s.title}</p>
                <p className="text-xs text-gray-600">
                  OC: {s.oc.length ? s.oc.map((p) => p.name).join(", ") : <span className="font-medium text-red-700">open</span>}
                  {" · "}Helpers: {s.helpers.length ? s.helpers.map((p) => p.name).join(", ") : "–"}
                  {gaps.helpers > 0 && <span className="font-medium text-amber-700"> ({gaps.helpers} open)</span>}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {a.mine && <Badge tone="blue">You: {a.mine === "oc" ? "OC" : "helper"}</Badge>}
                {a.takeOc && (
                  <Button size="sm" disabled={pending} onClick={() => run(takeDuty, { internal_event_id: s.id, duty: "oc" }, undefined, "You're the OC – thanks!", () => show({ id: s.id, duty: "oc" }))}>
                    <UserPlus className="size-4" aria-hidden="true" /> Be OC
                  </Button>
                )}
                {a.takeHelper && (
                  <Button size="sm" variant={a.takeOc ? "outline" : "default"} disabled={pending} onClick={() => run(takeDuty, { internal_event_id: s.id, duty: "helper" }, undefined, "You're helping – thanks!", () => show({ id: s.id, duty: "helper" }))}>
                    <UserPlus className="size-4" aria-hidden="true" /> Help
                  </Button>
                )}
                {a.drop && (
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={pending}
                    onClick={async () => {
                      if (await confirm({ title: `Drop out of ${s.title}?`, body: "Your slot opens for someone else.", confirmLabel: "Drop out", cancelLabel: "Stay", danger: true }))
                        run(dropDuty, { internal_event_id: s.id }, undefined, "You're off this date.", () => show({ id: s.id, duty: null }));
                    }}
                  >
                    Drop out
                  </Button>
                )}
                {a.tooLateToDrop && <span className="text-xs text-gray-500">Less than {DUTY_DROP_HOURS} h to go – can&apos;t make it? Tell HR.</span>}
                {!a.mine && !a.takeOc && !a.takeHelper && <span className="text-xs text-gray-500">{newbie && gaps.oc && !gaps.helpers ? "Needs a member as OC" : "Full"}</span>}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
