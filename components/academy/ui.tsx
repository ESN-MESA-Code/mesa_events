// MESA Academy's presentational pieces (server-safe): rich text, the
// annotated screenshots, the practice-mode labels, placeholders.
import { useId } from "react";
import { FlaskConical, Hand, Search, PencilLine } from "lucide-react";
import shots from "@/lib/academy/shots.json";
import { ShotZoom } from "./ShotZoom";
import type { PracticeMode, ShotKey } from "@/lib/academy/types";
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

export const MODE: Record<PracticeMode, { label: string; long: string; icon: typeof Search; className: string }> = {
  explore: { label: "Explore", long: "Look around in MESA – nothing changes.", icon: Search, className: "bg-esn/[0.07] text-esn ring-esn/15" },
  real: { label: "Real action", long: "A real step you'd take anyway – only do it if you mean it.", icon: Hand, className: "bg-warning-soft text-[#9A4F06] ring-[#F39A3C]/30" },
  studio: { label: "Practice studio", long: "Practise right here – nothing is saved or sent.", icon: FlaskConical, className: "bg-success-soft text-emerald-800 ring-emerald-200" },
};

export function ModeBadge({ mode, className }: { mode: PracticeMode; className?: string }) {
  const m = MODE[mode];
  const Icon = m.icon;
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset", m.className, className)} title={m.long}>
      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
      {m.label}
    </span>
  );
}

/**
 * A real screenshot of MESA (demo data, scripts/academy-screenshots.mjs)
 * with numbered markers; the legend below repeats every marker in words, so
 * nothing depends on seeing the picture or its colours.
 */
export function AnnotatedShot({ shot, caption, className, priority }: { shot: ShotKey; caption?: string; className?: string; priority?: boolean }) {
  // One mission shows the same picture twice.
  const legendId = useId();
  const s = shots[shot];
  if (!s) return null;
  const mobile = s.viewport === "mobile";
  return (
    <figure className={cn("min-w-0", mobile && "mx-auto w-full max-w-[300px]", className)} data-testid={`shot-${shot}`}>
      <div className={cn("relative overflow-hidden border border-gray-200 bg-white shadow-card", mobile ? "rounded-[1.75rem] border-[6px] border-gray-900" : "rounded-xl")}>
        {/* A plain <img>: the pictures sit behind the sign-in, where the image optimiser cannot fetch them. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={s.src}
          srcSet={`${s.srcSm} ${Math.round(s.width / 2)}w, ${s.src} ${s.width}w`}
          sizes={mobile ? "300px" : "(min-width: 1280px) 560px, (min-width: 1024px) 800px, 100vw"}
          alt={`Screenshot of MESA: ${caption ?? shot} (demo data). The numbered markers are explained below.`}
          width={s.width}
          height={s.height}
          loading={priority ? "eager" : "lazy"}
          decoding="async"
          className="block h-auto w-full"
          aria-describedby={legendId}
        />
        {s.marks.map((m) => (
          <span key={m.n} aria-hidden="true">
            <span
              className="pointer-events-none absolute rounded-md outline-2 outline-offset-2 outline-[#F39A3C] outline-dashed"
              style={{ left: `${m.x}%`, top: `${m.y}%`, width: `${m.w}%`, height: `${m.h}%` }}
            />
            <span
              className="absolute flex h-6 w-6 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-esn text-xs font-bold text-white shadow-md ring-2 ring-white"
              style={{ left: `${Math.max(2, m.x)}%`, top: `${Math.max(3, m.y)}%` }}
            >
              {m.n}
            </span>
          </span>
        ))}
        <ShotZoom shot={s} caption={caption ?? shot} mobile={mobile} />
      </div>
      <figcaption className="mt-3 space-y-1.5 text-sm text-gray-700">
        {caption && <span className="block font-medium text-gray-900">{caption}</span>}
        <ol id={legendId} className="space-y-1.5">
          {s.marks.map((m) => (
            <li key={m.n} className="flex gap-2">
              <span className="mt-px flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-esn text-[11px] font-bold text-white" aria-hidden="true">
                {m.n}
              </span>
              <span>
                <span className="sr-only">Marker {m.n}: </span>
                {m.label}
              </span>
            </li>
          ))}
        </ol>
        <span className="block text-xs text-gray-500">Demo data – fictional people. Your MESA shows your own events.</span>
      </figcaption>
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
