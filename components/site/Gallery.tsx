import type { SitePhoto } from "@/content/site/photos";
import { photoExists } from "@/lib/site/photos";
import { cn } from "@/lib/utils";
import { Photo } from "./Photo";

// Bento layout: on phones 2 columns (the first photo full width), from
// 1024 px a 4-column grid with a large first tile.
const FIRST = "col-span-2 row-span-2 aspect-square lg:aspect-auto";
const OTHER = "aspect-[4/5] lg:aspect-auto";
/**
 * Wide-screen spans so the grid never ends in a gap: beside the large first
 * tile is a 2×2 block, then rows of four.
 */
function span(i: number, n: number): string | undefined {
  const rest = n - 1;
  if (i === 0 || rest === 0) return undefined;
  if (rest < 4) {
    if (rest === 1) return "lg:col-span-2 lg:row-span-2";
    if (rest === 2) return "lg:col-span-2";
    return i === n - 1 ? "lg:col-span-2" : undefined;
  }
  const inLastRow = (rest - 4) % 4;
  return i === n - 1 && inLastRow ? ["", "lg:col-span-4", "lg:col-span-3", "lg:col-span-2"][inLastRow] : undefined;
}
const SIZES = ["(min-width: 1024px) 600px, 100vw", "(min-width: 1024px) 300px, 50vw"];

/**
 * "Life at ESN MESA": photos from our events. Only photos whose file is
 * there are shown (round 2026-12-19: no empty colour tiles between real
 * photos); with none at all, the slots show as colour fields. Lazy-loaded.
 */
export function Gallery({ photos }: { photos: SitePhoto[] }) {
  const real = photos.filter((p) => photoExists(p.src));
  const shown = (real.length ? real : photos).slice(0, 7);
  return (
    <ul className="grid grid-cols-2 gap-3 sm:gap-4 lg:auto-rows-[220px] lg:grid-cols-4">
      {shown.map((p, i) => {
        return (
          <li key={p.src} className={cn("overflow-hidden rounded-[20px]", i === 0 ? FIRST : OTHER, span(i, shown.length))}>
            <Photo photo={p} sizes={SIZES[i === 0 ? 0 : 1]!} className="h-full w-full" />
          </li>
        );
      })}
    </ul>
  );
}
