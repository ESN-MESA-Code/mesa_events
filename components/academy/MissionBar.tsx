"use client";

// The mission bar: while a member works through a part of an Academy mission
// in MESA itself, the current task sits at the bottom of every app page, with
// Done and the way back – no switching between the Academy and the app for
// every tick. Reads only the browser's Academy state (lib/academy/store.ts),
// never the mission texts or the server; with nothing started it renders
// nothing. Not on the Academy's own pages, which show the tasks themselves.
import { useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Check, ShieldCheck, Sparkles, X } from "lucide-react";
import { EMPTY, read, subscribe, write } from "@/lib/academy/store";

export function MissionBar() {
  const pathname = usePathname();
  const state = useSyncExternalStore(subscribe, read, () => EMPTY);
  const doing = state.doing;
  if (!doing || pathname.startsWith("/academy")) return null;

  const done = new Set(state.done);
  const idOf = (t: { id: string }) => `${doing.mission}:${doing.workflow}:${t.id}`;
  const index = doing.tasks.findIndex((t) => !done.has(idOf(t)));
  const task = index >= 0 ? doing.tasks[index] : null;
  const back = `/academy/${doing.mission}#${doing.workflow}`;

  const tick = () => {
    if (!task) return;
    const cur = read();
    write({ ...cur, done: cur.done.includes(idOf(task)) ? cur.done : [...cur.done, idOf(task)] });
  };
  const close = () => {
    write({ ...read(), doing: undefined });
  };

  return (
    <>
      {/* Room for the bar, so it never covers the end of a page. */}
      <div aria-hidden="true" className="h-28" />
      <section
        aria-label={`MESA Academy: Mission ${doing.number}`}
        className="fixed inset-x-2 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-20 mx-auto max-w-xl rounded-2xl border border-esn/20 bg-white/95 px-4 py-3 shadow-2xl backdrop-blur lg:bottom-4"
        data-testid="mission-bar"
      >
        <div className="flex items-center gap-2 text-xs font-semibold text-esn">
          <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span className="min-w-0 truncate">
            Mission {doing.number} · {doing.part}
          </span>
          <span className="ml-auto shrink-0 tabular-nums text-gray-500">{task ? `${index + 1} of ${doing.tasks.length}` : "Done"}</span>
          <button type="button" onClick={close} className="-mr-1 shrink-0 rounded-md p-1 text-gray-500 hover:bg-gray-100 hover:text-gray-900 focus-visible:outline-2 focus-visible:outline-ring" aria-label="Close the mission bar">
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
        <p className="mt-1 text-[15px] font-medium leading-snug text-gray-900" aria-live="polite" data-testid="mission-bar-task">
          {task ? task.text : "All tasks of this part done – the mission continues in the Academy."}
        </p>
        {task && doing.safety && (
          <p className="mt-1 flex gap-1.5 text-xs text-gray-600">
            <ShieldCheck className="mt-px h-3.5 w-3.5 shrink-0 text-esn" aria-hidden="true" />
            <span className="line-clamp-2">{doing.safety}</span>
          </p>
        )}
        <div className="mt-2 flex flex-wrap items-center gap-2">
          {task && (
            <button type="button" onClick={tick} className="inline-flex items-center gap-1.5 rounded-lg bg-esn px-3 py-1.5 text-sm font-semibold text-white hover:bg-esn/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring" data-testid="mission-bar-done">
              <Check className="h-4 w-4" aria-hidden="true" /> Done
            </button>
          )}
          {task?.href && task.href.split("#")[0] !== pathname && (
            <Link href={task.href} className="rounded-lg px-3 py-1.5 text-sm font-semibold text-esn hover:bg-esn/[0.06]">
              Take me there
            </Link>
          )}
          <Link
            href={back}
            onClick={task ? undefined : close}
            className={task ? "ml-auto rounded-lg px-2 py-1.5 text-sm font-medium text-gray-600 hover:bg-gray-100 hover:text-gray-900" : "inline-flex items-center gap-1.5 rounded-lg bg-esn px-3 py-1.5 text-sm font-semibold text-white hover:bg-esn/90"}
            data-testid="mission-bar-back"
          >
            {task ? "Back to the mission" : "Continue the mission"}
          </Link>
        </div>
      </section>
    </>
  );
}
