import type { SemesterStats } from "@/lib/public-data";
import { cn } from "@/lib/utils";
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

/** The semester in figures: events, volunteers, check-ins, countries, each on its ESN colour. Organisation-wide only. */
export function SemesterNumbers({ stats, compact = false }: { stats: SemesterStats; compact?: boolean }) {
  const figures = [
    { value: stats.events, label: "events", tile: "bg-magenta text-paper", text: "text-magenta" },
    { value: stats.volunteers, label: "volunteers", tile: "bg-cyan text-ink", text: "text-blue" },
    ...(compact ? [] : [{ value: stats.checkins, label: "check-ins", tile: "bg-orange text-ink", text: "" }]),
    { value: stats.countries, label: "countries", tile: "bg-green text-ink", text: "text-[#37700F]" },
  ].filter((f) => f.value > 0);
  if (!figures.length) return null;
  return (
    <dl className={compact ? "flex flex-wrap gap-x-12 gap-y-6" : "grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4"}>
      {figures.map((f) => (
        <div key={f.label} className={cn("flex flex-col-reverse", !compact && `gap-2 rounded-[24px] p-5 sm:p-7 ${f.tile}`)}>
          <dt className="text-[19px] font-bold">{f.label}</dt>
          <dd className={cn("display leading-none", compact ? `text-[48px] lg:text-[64px] ${f.text}` : "text-[52px] sm:text-[72px] lg:text-[64px]")}>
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
          <li key={c.code} className="rounded-full bg-paper px-3.5 py-1.5 text-[15px] font-bold text-blue ring-1 ring-line">
            {countryName(c.code)}
          </li>
        ))}
        {rest > 0 && <li className="rounded-full px-3.5 py-1.5 text-[15px] font-bold text-quiet">and more</li>}
      </ul>
    </div>
  );
}
