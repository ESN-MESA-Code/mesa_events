"use client";

import { useEffect } from "react";
import Link from "@/components/Link";
import { useRouter } from "next/navigation";
import { Check, ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { Select, buttonVariants } from "@/components/ui";
import { neighbours } from "@/lib/month";
import { cn } from "@/lib/utils";

export interface MonthChoice {
  /** "2026-11" */
  value: string;
  label: string;
  /** "done", "3 to do" … shown in the dropdown. */
  note?: string;
  /** For the mark in the compact selector: everything done, or behind. */
  state?: "done" | "late";
  /** Where the month leads (default: `path?month=…`). */
  href?: string;
}

const read = (key: string) => {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
};
const write = (key: string, value: string) => {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Private mode or storage blocked: the choice is just not remembered.
  }
};

/**
 * The month at the top of the team pages and the calendar (brief 2026-10-29, C):
 * ← → and a dropdown, ?month=YYYY-MM in the URL. Without a month in the URL
 * the page opens on the viewer's last choice (this browser) when it is still
 * offered, else on the server's default (the first month with work).
 */
export function MonthSelector({
  options,
  current,
  path,
  storageKey,
  explicit,
  extra,
  title = false,
  compact = false,
}: {
  options: MonthChoice[];
  current: string | null;
  path: string;
  storageKey: string;
  /** The URL named the month. */
  explicit: boolean;
  /** An extra entry at the end, e.g. "+ Plan a new month". */
  extra?: { label: string; href: string };
  /** The month as the page's heading (the Calendar): quiet arrows, a large month name. */
  title?: boolean;
  /** Closed it shows the month alone with a small mark, where the page says the rest; the list still has every note. */
  compact?: boolean;
}) {
  const router = useRouter();
  const values = options.map((o) => o.value);
  const href = (v: string) => options.find((o) => o.value === v)?.href ?? `${path}?month=${v}`;

  useEffect(() => {
    if (explicit) {
      if (current) write(storageKey, current);
      return;
    }
    const remembered = read(storageKey);
    if (remembered && remembered !== current && values.includes(remembered)) router.replace(href(remembered));
    // Runs when the page's month changes; `values`/`href` follow from the props.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [explicit, current, storageKey]);

  const here = options.find((o) => o.value === current);
  const { prev, next } = current ? neighbours(values, current) : { prev: null, next: null };
  const arrowClass = title ? "inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-gray-700 hover:bg-gray-100 hover:text-esn" : buttonVariants({ variant: "outline", size: "sm" });
  const arrow = (target: string | null, label: string, text: string) => {
    const shown = title ? text === "←" ? <ChevronLeft className="h-5 w-5" aria-hidden="true" /> : <ChevronRight className="h-5 w-5" aria-hidden="true" /> : text;
    return target ? (
      <Link href={href(target)} aria-label={label} className={arrowClass} data-testid={`month-arrow-${text === "←" ? "prev" : "next"}`}>
        {shown}
      </Link>
    ) : (
      <span aria-hidden="true" className={cn(arrowClass, "opacity-40")}>
        {shown}
      </span>
    );
  };

  return (
    <div className={cn("flex min-w-0 max-w-full items-center", title ? "gap-0.5" : "gap-2")} data-testid="month-selector">
      {arrow(prev, "Previous month", "←")}
      <span className={cn("relative", !compact && "contents")}>
      {compact && (
        <span aria-hidden="true" className="flex h-8 items-center gap-2 rounded-lg border border-gray-300 bg-white pl-3 pr-2 text-[13px] font-semibold text-gray-900 shadow-sm">
          {here?.state === "done" ? <Check className="h-3.5 w-3.5 text-emerald-700" strokeWidth={3} /> : <span className={cn("h-2 w-2 rounded-full", here?.state === "late" ? "bg-red-600" : "bg-esn")} />}
          {here?.label ?? "Pick a month"}
          <ChevronDown className="h-4 w-4 text-gray-500" />
        </span>
      )}
      <Select
        aria-label="Month"
        className={
          compact
            ? "peer absolute inset-0 h-full cursor-pointer p-0 opacity-0"
            : title
            ? "w-auto min-w-0 cursor-pointer border-transparent bg-transparent px-1.5 py-1 pr-7 text-lg font-bold text-gray-900 hover:border-gray-200 sm:text-xl"
            : "w-44 min-w-0 sm:w-auto sm:max-w-[22rem] sm:flex-none"
        }
        value={current ?? ""}
        onChange={(e) => {
          const v = e.target.value;
          if (extra && v === "__extra") return router.push(extra.href);
          write(storageKey, v);
          router.push(href(v));
        }}
      >
        {!current && <option value="">Pick a month</option>}
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
            {o.note ? ` · ${o.note}` : ""}
          </option>
        ))}
        {extra && <option value="__extra">{extra.label}</option>}
      </Select>
      {compact && <span aria-hidden="true" className="pointer-events-none absolute inset-0 rounded-lg peer-hover:bg-gray-900/[0.03] peer-focus-visible:ring-2 peer-focus-visible:ring-ring peer-focus-visible:ring-offset-2" />}
      </span>
      {arrow(next, "Next month", "→")}
    </div>
  );
}
