// MESA Academy's presentational pieces (server-safe): rich text, the
// annotated screenshots, placeholders.
import { PencilLine } from "lucide-react";
import shots from "@/lib/academy/shots.json";
import { Markers, ShotZoom } from "./ShotZoom";
import type { ShotKey } from "@/lib/academy/types";
import { cn } from "@/lib/utils";

/** Text with **bold** – the only markup the Academy's content uses. */
export function Rich({ text, className }: { text: string; className?: string }) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return (
    <span className={className}>
      {parts.map((p, i) => (p.startsWith("**") && p.endsWith("**") ? <strong key={i} className="font-semibold text-gray-900">{p.slice(2, -2)}</strong> : p))}
    </span>
  );
}

/** How many steps of a part its picture points at: always the first ones. */
export const marksOf = (shot: ShotKey): number => shots[shot].marks.length;

/** A part's steps. Those the picture points at carry its numbers, the others a dot. */
export function Steps({ steps, marked }: { steps: string[]; marked: number }) {
  return (
    <ol className="space-y-3" data-testid="part-steps">
      {steps.map((s, i) => (
        <li key={s} className="flex gap-3 text-[15px] leading-relaxed text-gray-700">
          <span className="flex h-6 w-6 shrink-0 items-center justify-center" aria-hidden="true">
            {i < marked ? <span className="flex h-6 w-6 items-center justify-center rounded-full bg-esn text-xs font-bold text-white">{i + 1}</span> : <span className="h-1.5 w-1.5 rounded-full bg-esn" />}
          </span>
          <Rich text={s} className="min-w-0" />
        </li>
      ))}
    </ol>
  );
}

/**
 * MESA's page for a mission part (demo data, scripts/academy-screenshots.mjs).
 * Marker 1 shows what step 1 says, and so on: the steps are its legend, so
 * nothing is said twice and nothing depends on seeing the picture.
 */
export function AnnotatedShot({ shot, title, steps }: { shot: ShotKey; title: string; steps: string[] }) {
  const s = shots[shot];
  return (
    <figure className="relative overflow-hidden rounded-xl border border-gray-200 bg-white shadow-card" data-testid={`shot-${shot}`}>
      {/* A plain <img>: the pictures sit behind the sign-in, where the image optimiser cannot fetch them. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={s.src}
        srcSet={`${s.srcSm} ${Math.round(s.width / 2)}w, ${s.src} ${s.width}w`}
        sizes="(min-width: 768px) 720px, 100vw"
        alt={`${title}: the page in MESA, with demo data. The numbered steps below explain it.`}
        width={s.width}
        height={s.height}
        loading="lazy"
        decoding="async"
        className="block h-auto w-full"
      />
      <Markers marks={s.marks} />
      <ShotZoom shot={s} title={title}>
        <Steps steps={steps} marked={s.marks.length} />
      </ShotZoom>
    </figure>
  );
}

/** A value only the ESN team can fill in (lib/academy/config.ts): clearly marked, never passed off as real. */
export function ToFillIn({ what, className }: { what: string; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-md border border-dashed border-[#F39A3C] bg-warning-soft px-1.5 py-0.5 text-xs font-semibold text-[#9A4F06]", className)} data-testid="to-fill-in">
      <PencilLine className="h-3 w-3" aria-hidden="true" />
      To fill in: {what}
    </span>
  );
}

/** The Academy's section heading with its small kicker ("A · Purpose"). */
export function Kicker({ children, className }: { children: React.ReactNode; className?: string }) {
  return <p className={cn("text-xs font-bold uppercase tracking-[0.08em] text-esn-secondary", className)}>{children}</p>;
}

/** Hides the app's header, footer and the Academy's own navigation when printing (guide, cards, workshop kit). */
export function PrintStyles() {
  return (
    <style>{`@media print {
  @page { size: A4; margin: 12mm; }
  body { background: #fff !important; }
  body header, body footer, nav[aria-label="Tabs"], [data-academy-nav], [data-no-print], nextjs-portal { display: none !important; }
  main { max-width: none !important; padding: 0 !important; }
  .print-break { break-before: page; }
  .print-avoid { break-inside: avoid; }
  a { text-decoration: none !important; }
}`}</style>
  );
}

/** Questions that open to their answer. */
export function Questions({ items }: { items: Array<{ q: string; a: string }> }) {
  return (
    <div className="mt-3 divide-y divide-gray-200 rounded-2xl border border-gray-200 bg-white">
      {items.map((t) => (
        <details key={t.q} className="group px-4 py-3">
          <summary className="cursor-pointer list-none font-medium text-gray-900 marker:hidden">
            <span className="mr-2 inline-block text-esn transition-transform group-open:rotate-90 motion-reduce:transition-none" aria-hidden="true">
              ›
            </span>
            {t.q}
          </summary>
          <p className="mt-1.5 pl-5 text-sm text-gray-700">{t.a}</p>
        </details>
      ))}
    </div>
  );
}
