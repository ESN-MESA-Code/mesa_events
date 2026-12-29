"use client";

// The way back: while a member looks at a mission's task in MESA itself, a
// line above the page says what to look for, lets them tick it, and leads back
// to the mission. It is part of the page, not laid over it, so it can't cover
// anything. It reads only the browser's Academy state (lib/academy/store.ts):
// no mission texts, no server, nothing about the page it stands on.
import { useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowLeft, X } from "lucide-react";
import { EMPTY, read, subscribe, write } from "@/lib/academy/store";

export function MissionBar() {
  const pathname = usePathname();
  const state = useSyncExternalStore(subscribe, read, () => EMPTY);
  const doing = state.doing;
  if (!doing || pathname.startsWith("/academy")) return null;
  const close = () => write({ ...read(), doing: undefined });
  const tick = (id: string, on: boolean) => {
    const cur = read();
    write({ ...cur, done: on ? [...cur.done.filter((x) => x !== id), id] : cur.done.filter((x) => x !== id) });
  };
  return (
    <section aria-label={`MESA Academy: Mission ${doing.number}`} className="mb-5 rounded-2xl border border-esn/25 bg-esn/[0.04] px-4 py-3" data-no-print data-testid="mission-bar">
      <div className="flex items-center gap-2">
        <p className="min-w-0 flex-1 text-sm font-semibold text-esn">
          Mission {doing.number} · {doing.title}
        </p>
        <button type="button" onClick={close} className="-mr-1 shrink-0 rounded-md p-1.5 text-gray-600 hover:bg-white hover:text-gray-900 focus-visible:outline-2 focus-visible:outline-ring" aria-label="Close the mission bar">
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
      <ul className="mt-1 space-y-1.5">
        {doing.tasks.map((t) => {
          const id = `${doing.mission}:${doing.part}:${t.id}`;
          return (
            <li key={t.id}>
              <label className="flex cursor-pointer items-start gap-3 text-[15px] leading-snug text-gray-900">
                <input type="checkbox" checked={state.done.includes(id)} onChange={(e) => tick(id, e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 accent-esn" />
                {t.text}
              </label>
            </li>
          );
        })}
      </ul>
      <Link href={`/academy/${doing.mission}#${doing.part}`} onClick={close} className="mt-2 inline-flex min-h-9 items-center gap-1.5 text-sm font-semibold text-esn hover:underline" data-testid="mission-bar-back">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back to the mission
      </Link>
    </section>
  );
}
