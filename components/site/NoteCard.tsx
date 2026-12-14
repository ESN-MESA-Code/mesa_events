import type { SiteNote } from "@/lib/public-data";
import { svgDataUrl } from "@/lib/public-data";
import { TINT } from "@/lib/site/bright";
import { hashString } from "@/lib/together/random";
import { cn } from "@/lib/utils";

/** Coloured paper, one per note. */
const PAPERS = Object.values(TINT).map((t) => t.pale);

/**
 * A public sugar note. Text is rendered as text (React escapes it); a drawing
 * only as an <img> with a data: URL – SVG never becomes part of the page.
 */
export function NoteCard({ note, className }: { note: SiteNote; className?: string }) {
  const drawing = svgDataUrl(note.drawingSvg);
  const from = note.authorLabel ?? "Anonymous";
  const to = note.recipientLabel ?? (note.eventTitle ? `${note.eventTitle} team` : "the volunteers");
  return (
    <figure className={cn("flex h-full flex-col gap-4 rounded-[22px] p-6 text-ink sm:p-7", className)} style={{ backgroundColor: PAPERS[hashString(note.id) % PAPERS.length] }}>
      {drawing && (
        // eslint-disable-next-line @next/next/no-img-element -- a data: URL, nothing to optimise
        <img src={drawing} alt={note.drawingAlt ?? "A drawing from the note"} className="max-h-48 w-full rounded-[14px] bg-paper object-contain p-2" loading="lazy" />
      )}
      {note.text && (
        <blockquote className="text-[19px] font-bold leading-snug sm:text-[21px]">
          <p>
            <span aria-hidden="true">“</span>
            {note.text}
            <span aria-hidden="true">”</span>
          </p>
        </blockquote>
      )}
      <figcaption className="mt-auto text-[15px] text-quiet">
        {from} <span aria-label="to">→</span> {to}
        {note.eventTitle && note.recipientLabel && <span className="block">{note.eventTitle}</span>}
      </figcaption>
    </figure>
  );
}
