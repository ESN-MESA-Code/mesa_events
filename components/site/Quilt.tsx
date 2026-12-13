import Link from "next/link";
import type { QuiltPatch } from "@/lib/public-data";
import { FAMILY_LABEL, familyColour, mediumDate } from "@/lib/site/format";

/**
 * The Semester Quilt, read-only: one patch per event in its category colour,
 * stitched with a dot per organiser and helper. Names only for people who
 * chose Public; the others are unnamed dots. Patches stitch in as they scroll
 * into view (CSS, off with reduced motion).
 */
export function Quilt({ patches }: { patches: QuiltPatch[] }) {
  if (!patches.length) return null;
  return (
    <ol className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6" aria-label="Semester Quilt: one patch per event">
      {patches.map((p, i) => {
        const c = familyColour(p.family);
        const named = p.contributors.filter((x) => x.name).map((x) => x.name as string);
        const label = `${p.title}, ${mediumDate(p.startsAt)}${p.family ? `, ${FAMILY_LABEL[p.family]}` : ""}: ${p.contributors.length} ${p.contributors.length === 1 ? "volunteer" : "volunteers"}${named.length ? ` (${named.join(", ")})` : ""}`;
        const body = (
          <>
            <span className="block text-[13px] font-black uppercase tracking-[0.06em] opacity-90">{mediumDate(p.startsAt)}</span>
            <span className="mt-1 line-clamp-3 block text-[16px] font-black leading-tight">{p.title}</span>
            <span className="mt-auto flex flex-wrap gap-1 pt-3" aria-hidden="true">
              {p.contributors.map((x, k) => (
                <span
                  key={k}
                  title={x.name ?? undefined}
                  className={x.role === "oc" ? "h-3 w-3 rounded-full border-2" : "h-2.5 w-2.5 rounded-full"}
                  style={x.role === "oc" ? { borderColor: c.smallFg } : { backgroundColor: c.smallFg, opacity: 0.75 }}
                />
              ))}
            </span>
          </>
        );
        return (
          <li key={p.eventId} className="quilt-patch" style={{ animationDelay: `${(i % 6) * 40}ms` }}>
            {p.slug ? (
              <Link href={`/events/${p.slug}`} aria-label={label} className="flex aspect-square flex-col rounded-[16px] p-3.5" style={{ backgroundColor: c.bg, color: c.smallFg }}>
                {body}
              </Link>
            ) : (
              <div role="img" aria-label={label} className="flex aspect-square flex-col rounded-[16px] p-3.5" style={{ backgroundColor: c.bg, color: c.smallFg }}>
                {body}
              </div>
            )}
          </li>
        );
      })}
    </ol>
  );
}
