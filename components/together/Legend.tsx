// The legend of the Quilt and the Constellation: the five category families,
// OC dot (filled) and helper dot (ring), or the stardust.
import { FAMILIES, FAMILY_STYLES, type Family, type FamilyStyle } from "@/lib/appreciation/colors";
import { cn } from "@/lib/utils";

export function LegendItems({ kind = "quilt", className, palette = FAMILY_STYLES }: { kind?: "quilt" | "sky"; className?: string; palette?: Record<Family, FamilyStyle> }) {
  return (
    <ul className={cn("flex flex-wrap gap-x-4 gap-y-2 text-[13px] text-[#DCD9EA]", className)} aria-label="Legend">
      {FAMILIES.map((f) => (
        <li key={f} className="flex items-center gap-1.5">
          <span
            aria-hidden
            className={kind === "quilt" ? "size-3 rounded-[3px]" : "h-[3px] w-[18px] rounded-sm"}
            style={{ background: palette[f].color }}
          />
          {palette[f].label}
        </li>
      ))}
      {kind === "quilt" ? (
        <>
          <li className="flex items-center gap-1.5">
            <span aria-hidden className="size-2.5 rounded-full bg-current" />
            OC
          </li>
          <li className="flex items-center gap-1.5">
            <span aria-hidden className="size-2.5 rounded-full border-2 border-current" />
            Helper
          </li>
        </>
      ) : (
        <li className="flex items-center gap-1.5">
          <span aria-hidden className="size-1 rounded-full bg-current" />
          Stardust: people who came
        </li>
      )}
    </ul>
  );
}
