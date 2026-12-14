import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft, ChevronRight, MonitorPlay, Sparkles } from "lucide-react";
import { appreciationEnabled } from "@/lib/features";
import { createSessionClient } from "@/lib/supabase/session";
import { isSemesterId, nextSemester, previousSemester, semesterIdOf, semesterLabel } from "@/lib/appreciation/semester";
import { LEVEL_LABELS, loadMyVisibility } from "@/lib/appreciation/visibility";
import { loadTogether } from "@/lib/together/load";
import { loadTogetherDetails } from "@/lib/together/details";
import { buildQuilt } from "@/lib/together/quilt";
import { buildSky, skyInputs } from "@/lib/together/sky";
import { countryName } from "@/lib/countries";
import { Legend } from "@/components/together/Legend";
import { QuiltView, QUILT_FOOTER } from "@/components/together/QuiltView";
import { QuiltList } from "@/components/together/QuiltList";
import { SkyView } from "@/components/together/SkyView";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Together" };

type View = "quilt" | "sky" | "list";

// /together (appreciation M3/M4, 2026-12-13): the Semester Quilt – every
// event a patch in its week, every dot someone who made it happen – with
// "View as list" and, on tablets and desktops, the Constellation. Built
// from together_data() (visibility applied per viewer in the database) and
// together_details(); earlier semesters through ?semester=. Ordered by time
// only: no per-person counts, no sorting by people.
export default async function TogetherPage({ searchParams }: { searchParams: Promise<{ semester?: string; view?: string }> }) {
  if (!(await appreciationEnabled())) notFound();
  const sp = await searchParams;
  const current = semesterIdOf(new Date());
  const semester = sp.semester && isSemesterId(sp.semester) && sp.semester <= current ? sp.semester : current;
  const view: View = sp.view === "sky" || sp.view === "list" ? sp.view : "quilt";
  const supabase = await createSessionClient();
  const [data, details, visibility] = await Promise.all([loadTogether(supabase, semester), loadTogetherDetails(supabase, semester), loadMyVisibility(supabase)]);
  const layout = buildQuilt(data, details);
  const level = visibility ? LEVEL_LABELS[view === "sky" ? visibility.constellation : visibility.quilt] : null;
  const href = (p: { semester?: string; view?: View }) => {
    const q = new URLSearchParams();
    const s = p.semester ?? semester;
    const v = p.view ?? view;
    if (s !== current) q.set("semester", s);
    if (v !== "quilt") q.set("view", v);
    const qs = q.toString();
    return `/together${qs ? `?${qs}` : ""}`;
  };
  const prev = previousSemester(semester);
  const next = semester < current ? nextSemester(semester) : null;
  const lastWeek = data.semester.current_week ?? data.semester.weeks;

  const sky =
    view === "sky"
      ? buildSky(
          skyInputs(
            layout.patches.map((p) => ({
              id: p.id,
              title: p.title,
              week: p.week,
              family: p.family,
              checkins: p.checkins,
              returning: p.returning,
              countryCodes: p.countryCodes,
              contributors: [...p.oc, ...p.helpers],
            }))
          )
        )
      : null;
  const countryNames = sky ? Object.fromEntries([...new Set(layout.patches.flatMap((p) => p.countryCodes))].map((c) => [c, countryName(c)])) : {};

  const tab = (v: View, label: string, extra?: string) => (
    <Link
      href={href({ view: v })}
      aria-current={view === v ? "page" : undefined}
      className={cn(
        "inline-flex min-h-10 items-center rounded-full px-4 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white",
        view === v ? "bg-white text-[#1D1B3A]" : "text-[#DCD9EA] hover:text-white",
        extra
      )}
    >
      {label}
    </Link>
  );

  return (
    <section className="-mx-3 -my-6 bg-[#16143A] px-4 py-6 text-white sm:mx-0 sm:my-0 sm:rounded-3xl sm:p-8 lg:px-12 lg:py-10" data-testid="together">
      <header className="mb-6 flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between lg:gap-6">
        <div className="flex min-w-0 flex-col gap-1.5">
          <p className="text-[13px] font-semibold uppercase tracking-[.1em] text-[#9FE3FB]">ESN MESA · {semesterLabel(semester)}</p>
          <h1 className="text-3xl font-bold leading-tight sm:text-4xl lg:text-[44px]">{view === "sky" ? "Our sky this semester" : "Stitched together this semester"}</h1>
          <p className="text-[15px] text-[#B9B5CC]">
            {view === "sky"
              ? "Every star is one of us. Every event draws lines between the people who made it happen, and the stardust is everyone who came."
              : "Every patch is an event. Every dot is someone who made it happen; the stitches are the people who came."}
          </p>
          {level && (
            <p className="mt-1 text-sm text-[#DCD9EA]" data-testid="together-visibility">
              Your visibility: <span className="font-semibold text-white">{level}</span> ·{" "}
              <Link href="/profile#visibility" className="font-semibold text-[#9FE3FB] underline-offset-4 hover:text-white hover:underline">
                Change
              </Link>
            </p>
          )}
        </div>
        <div className="flex flex-col items-start gap-3 lg:items-end">
          <div className="flex flex-wrap items-center gap-2">
            <nav aria-label="View" className="flex flex-wrap gap-1 rounded-full bg-white/10 p-1">
              {tab("quilt", "Quilt")}
              {tab("sky", "Constellation", "hidden sm:inline-flex")}
              {tab("list", "View as list")}
            </nav>
            <Link href="/show/setup" className="hidden min-h-10 items-center gap-1.5 rounded-full border border-white/30 px-4 text-sm font-semibold text-white hover:bg-white/10 sm:inline-flex">
              <MonitorPlay className="size-4" aria-hidden />
              Show mode
            </Link>
            {/* Wrapped explains itself before it opens (the last two weeks of the semester). */}
            <Link href="/wrapped" className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-white/30 px-4 text-sm font-semibold text-white hover:bg-white/10">
              <Sparkles className="size-4" aria-hidden />
              Your Wrapped
            </Link>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <nav aria-label="Semester" className="flex items-center gap-1 text-sm">
              <Link href={href({ semester: prev })} className="inline-flex size-10 items-center justify-center rounded-full text-[#DCD9EA] hover:bg-white/10" aria-label={`Previous semester: ${semesterLabel(prev)}`}>
                <ChevronLeft className="size-5" aria-hidden />
              </Link>
              <span className="min-w-32 text-center font-semibold" data-testid="together-semester">
                {semesterLabel(semester)}
              </span>
              {next ? (
                <Link href={href({ semester: next })} className="inline-flex size-10 items-center justify-center rounded-full text-[#DCD9EA] hover:bg-white/10" aria-label={`Next semester: ${semesterLabel(next)}`}>
                  <ChevronRight className="size-5" aria-hidden />
                </Link>
              ) : (
                <span className="inline-flex size-10 items-center justify-center text-white/20" aria-hidden>
                  <ChevronRight className="size-5" />
                </span>
              )}
            </nav>
            {view !== "list" && <Legend kind={view === "sky" ? "sky" : "quilt"} />}
          </div>
        </div>
      </header>

      {view === "list" && (
        <>
          <QuiltList layout={layout} />
          <p className="mt-4 text-xs text-[#B9B5CC]">{QUILT_FOOTER}</p>
        </>
      )}
      {view === "quilt" && <QuiltView layout={layout} empty={layout.patches.length ? undefined : "No events in this semester yet. The first patch is coming."} />}
      {view === "sky" && sky && (
        <>
          <div className="hidden sm:block">
            <SkyView sky={sky} semester={semester} lastWeek={lastWeek} countryNames={countryNames} />
          </div>
          <div className="sm:hidden">
            <p className="mb-4 rounded-2xl bg-white/10 p-4 text-sm text-[#DCD9EA]" role="status">
              The Constellation is best viewed on a big screen. Here is the Quilt instead.
            </p>
            <QuiltView layout={layout} />
          </div>
        </>
      )}
    </section>
  );
}
