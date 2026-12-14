// The homepage's "This semester, together" card (spec "Homepage
// thumbnail"): the last 10 weeks of the Semester Quilt as plain coloured
// squares (no labels, no dots), at most 2 per week with "+n" for more, and
// one line "N events so far, made by M helpers and OCs". The whole card
// links to /together. Server component; renders nothing while the
// appreciation switch is off or for a non-member.
//
// Props (all optional):
//   data      – together_data() of the current semester, when the page has it
//               already (else the component loads it with the request's session)
//   weeks     – how many weeks to show, default 10
//   className – extra classes on the card (grid placement on the homepage)
//
// Usage: <QuiltThumbnail /> (an async server component: render it in a
// server component, optionally inside <Suspense>).
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { appreciationEnabled } from "@/lib/features";
import { createSessionClient } from "@/lib/supabase/session";
import { familyStyle } from "@/lib/appreciation/colors";
import { loadTogether, type TogetherData } from "@/lib/together/load";
import { buildQuilt, thumbnailLine, thumbnailWeeks } from "@/lib/together/quilt";
import { cn } from "@/lib/utils";

export interface QuiltThumbnailProps {
  data?: TogetherData;
  weeks?: number;
  className?: string;
}

export async function QuiltThumbnail({ data, weeks = 10, className }: QuiltThumbnailProps) {
  if (!(await appreciationEnabled())) return null;
  let together = data;
  if (!together) {
    try {
      together = await loadTogether(await createSessionClient());
    } catch {
      return null;
    }
  }
  const layout = buildQuilt(together);
  const columns = thumbnailWeeks(layout, together.semester.current_week, weeks, 2);
  const line = thumbnailLine(together.totals.events, together.totals.people);
  return (
    <Link
      href="/together"
      className={cn(
        "group block rounded-2xl bg-[#16143A] p-5 text-white focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-esn-accent",
        className
      )}
      data-testid="quilt-thumbnail"
      aria-label={`This semester, together: ${line}. Open the Semester Quilt.`}
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-base font-semibold">This semester, together</h2>
        <ArrowRight className="size-4 text-[#9FE3FB] transition-transform group-hover:translate-x-0.5" aria-hidden />
      </div>
      <div className="mt-4 grid gap-1.5" style={{ gridTemplateColumns: `repeat(${Math.max(columns.length, 1)}, minmax(0, 1fr))` }} aria-hidden>
        {columns.map((c) => (
          <div key={c.week} className="flex flex-col gap-1.5">
            {c.squares.map((s) => (
              <span key={s.id} className="aspect-square rounded-[5px]" style={{ background: familyStyle(s.family).color }} />
            ))}
            {c.more > 0 && <span className="text-center text-[11px] font-semibold leading-none text-[#DCD9EA]">+{c.more}</span>}
            {c.squares.length === 0 && <span className="aspect-square rounded-[5px] border border-dashed border-[#4A4778]" />}
          </div>
        ))}
      </div>
      <p className="mt-4 text-sm text-[#DCD9EA]">{line}</p>
    </Link>
  );
}

export default QuiltThumbnail;
