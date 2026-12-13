import type { SemesterStats } from "@/lib/public-data";
import { CountUp } from "./CountUp";

const regionNames = (() => {
  try {
    return new Intl.DisplayNames(["en"], { type: "region" });
  } catch {
    return null;
  }
})();

export function countryName(code: string): string {
  if (code === "other") return "Other countries";
  try {
    return regionNames?.of(code.toUpperCase()) ?? code.toUpperCase();
  } catch {
    return code.toUpperCase();
  }
}

/** Big figures on the magenta field: events, volunteers, check-ins, countries. Organisation-wide only. */
export function SemesterNumbers({ stats, compact = false }: { stats: SemesterStats; compact?: boolean }) {
  const figures = [
    { value: stats.events, label: "events" },
    { value: stats.volunteers, label: "volunteers" },
    ...(compact ? [] : [{ value: stats.checkins, label: "check-ins" }]),
    { value: stats.countries, label: "countries" },
  ].filter((f) => f.value > 0);
  if (!figures.length) return null;
  return (
    <dl className="grid grid-cols-2 gap-x-8 gap-y-6 sm:flex sm:flex-wrap sm:gap-x-12">
      {figures.map((f) => (
        <div key={f.label} className="flex flex-col-reverse">
          <dt className="text-[19px] font-bold">{f.label}</dt>
          <dd className="display text-[48px] leading-none lg:text-[64px]">
            <CountUp value={f.value} />
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** Where people came from: a strip of countries (typographic – flag emoji don't render on Windows). */
export function CountryStrip({ stats, max = 24 }: { stats: SemesterStats; max?: number }) {
  const list = stats.countryTotals.filter((c) => c.code !== "other").slice(0, max);
  if (!list.length) return null;
  const rest = stats.countryTotals.length - list.length;
  return (
    <div>
      <h3 className="sr-only">Countries people came from</h3>
      <ul className="flex flex-wrap gap-2" aria-label="Countries people came from">
        {list.map((c) => (
          <li key={c.code} className="rounded-full bg-paper px-3.5 py-1.5 text-[15px] font-bold text-ink">
            {countryName(c.code)}
          </li>
        ))}
        {rest > 0 && <li className="rounded-full border-2 border-paper px-3.5 py-1 text-[15px] font-bold text-paper">and more</li>}
      </ul>
    </div>
  );
}
