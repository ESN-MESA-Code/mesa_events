import type { SitePhoto } from "@/content/site/photos";
import { cn } from "@/lib/utils";
import { Photo } from "./Photo";

// Bento layout: on phones 2 columns (the first photo full width), from
// 1024 px a 4-column grid with a large first tile. All lazy-loaded.
const SPANS = [
  "col-span-2 row-span-2 aspect-square lg:aspect-auto",
  "aspect-[4/5] lg:aspect-auto",
  "aspect-[4/5] lg:aspect-auto",
  "col-span-2 aspect-[16/9] lg:col-span-1 lg:aspect-auto",
  "aspect-[4/5] lg:aspect-auto",
  "aspect-[4/5] lg:col-span-2 lg:aspect-auto",
  "col-span-2 aspect-[16/9] lg:aspect-auto",
];
const SIZES = ["(min-width: 1024px) 600px, 100vw", "(min-width: 1024px) 300px, 50vw"];

/** "Life at ESN MESA": photos from our events as a bento grid. */
export function Gallery({ photos }: { photos: SitePhoto[] }) {
  return (
    <ul className="grid grid-cols-2 gap-3 sm:gap-4 lg:auto-rows-[220px] lg:grid-cols-4">
      {photos.slice(0, SPANS.length).map((p, i) => (
        <li key={p.src} className={cn("overflow-hidden rounded-[20px]", SPANS[i])}>
          <Photo photo={p} sizes={SIZES[i === 0 ? 0 : 1]!} className="h-full w-full" />
        </li>
      ))}
    </ul>
  );
}
