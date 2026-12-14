import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft, ChevronRight, LayoutGrid, List, MonitorPlay, Sparkles } from "lucide-react";
import { appreciationEnabled } from "@/lib/features";
import { createSessionClient } from "@/lib/supabase/session";
import { isSemesterId, nextSemester, previousSemester, semesterIdOf, semesterLabel } from "@/lib/appreciation/semester";
import { LEVEL_LABELS, loadMyVisibility } from "@/lib/appreciation/visibility";
import { loadTogether } from "@/lib/together/load";
import { loadTogetherDetails } from "@/lib/together/details";
import { buildQuilt } from "@/lib/together/quilt";
import { buildSky, insetSky, skyInputs } from "@/lib/together/sky";
import { countryName } from "@/lib/countries";
import { Legend, LegendItems } from "@/components/together/Legend";
import css from "@/components/together/together.module.css";
import { QuiltView, QUILT_FOOTER } from "@/components/together/QuiltView";
import { QuiltList } from "@/components/together/QuiltList";
import { SkyView } from "@/components/together/SkyView";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Together" };

type View = "quilt" | "sky" | "list";

/** The hero sky's canvas: wider than the app's, so it fills a big screen. */
const HERO_W = 1600;
const HERO_H = 680;

// /together (appreciation M3/M4, 2026-12-13; one page since 2026-12-14): a
// full-width night sky – the Constellation, playing the semester on arrival
// (a picture on phones) – and below it the Semester Quilt, every event a
// patch in its week, every dot someone who made it happen. "View as list"
// is the text version. ?view=sky still opens the page (old links). Built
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
  const level = visibility
    ? visibility.constellation === visibility.quilt
      ? LEVEL_LABELS[visibility.quilt]
      : `${LEVEL_LABELS[visibility.constellation]} in the sky, ${LEVEL_LABELS[visibility.quilt]} on the Quilt`
    : null;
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

  const inputs =
    view !== "list" && layout.patches.length
      ? skyInputs(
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
      : null;
  const sky = inputs ? insetSky(buildSky(inputs, HERO_W, HERO_H), 150, 70) : null;
  // Phones: the same people on a tall canvas, so the picture fills the screen.
  const phoneSky = inputs ? insetSky(buildSky(inputs, 900, 820), 40, 50) : null;
  const countryNames = sky ? Object.fromEntries([...new Set(layout.patches.flatMap((p) => p.countryCodes))].map((c) => [c, countryName(c)])) : {};

  const pill =
    "inline-flex min-h-10 items-center gap-1.5 rounded-full bg-white/[0.07] px-4 text-sm font-semibold text-white ring-1 ring-white/15 backdrop-blur transition-colors hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white";

  return (
    <div
      data-fullbleed
      data-testid="together"
      className="relative isolate -mb-6 -mt-6 ml-[calc(50%-50vw)] w-screen overflow-hidden bg-[#0A0920] text-white sm:-mb-8 sm:-mt-8"
    >
      {/* Deep space: a nebula in the ESN colours, a few shooting stars. */}
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[1100px]">
        <div
          className={cn("absolute inset-0", css.nebula)}
          style={{
            background:
              "radial-gradient(45% 40% at 18% 32%, rgba(236,0,140,.22), transparent 70%), radial-gradient(42% 42% at 82% 38%, rgba(0,174,239,.2), transparent 70%), radial-gradient(35% 30% at 52% 72%, rgba(46,49,146,.55), transparent 70%), radial-gradient(30% 25% at 65% 12%, rgba(122,193,67,.08), transparent 70%)",
          }}
        />
        <span className={css.shoot} style={{ top: "14%", left: "78%", "--sd": "13s", "--sdl": "4s" } as React.CSSProperties} />
        <span className={css.shoot} style={{ top: "34%", left: "96%", "--sd": "17s", "--sdl": "10s" } as React.CSSProperties} />
        <span className={css.shoot} style={{ top: "8%", left: "48%", "--sd": "21s", "--sdl": "15s" } as React.CSSProperties} />
      </div>
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-[900px] -z-10 h-[600px] bg-gradient-to-b from-transparent via-[#0A0920] to-[#0A0920]" />

      <header className="relative z-10 mx-auto flex max-w-6xl flex-col gap-6 px-4 pt-10 sm:pt-14 lg:flex-row lg:items-end lg:justify-between">
        <div className="flex min-w-0 flex-col gap-2">
          <p className="text-[13px] font-semibold uppercase tracking-[.18em] text-[#9FE3FB]">ESN MESA · {semesterLabel(semester)}</p>
          <h1 className="bg-gradient-to-r from-white via-white to-[#9FE3FB] bg-clip-text text-4xl font-bold leading-[1.05] tracking-tight text-transparent sm:text-5xl lg:text-[64px]">
            Our sky this semester
          </h1>
          <p className="max-w-[54ch] text-[15px] text-[#C9C5DD] sm:text-base">
            Every star is one of us. Every event draws lines between the people who made it happen, and the stardust is everyone who came.
          </p>
          {level && (
            <p className="text-sm text-[#DCD9EA]" data-testid="together-visibility">
              Your visibility: <span className="font-semibold text-white">{level}</span> ·{" "}
              <Link href="/profile#visibility" className="font-semibold text-[#9FE3FB] underline-offset-4 hover:text-white hover:underline">
                Change
              </Link>
            </p>
          )}
        </div>
        <div className="flex flex-col items-start gap-3 lg:items-end">
          <nav aria-label="Semester" className="flex items-center gap-1 rounded-full bg-white/[0.06] p-1 text-sm ring-1 ring-white/10 backdrop-blur">
            <Link href={href({ semester: prev })} className="inline-flex size-9 items-center justify-center rounded-full text-[#DCD9EA] hover:bg-white/10" aria-label={`Previous semester: ${semesterLabel(prev)}`}>
              <ChevronLeft className="size-5" aria-hidden />
            </Link>
            <span className="min-w-32 text-center font-semibold" data-testid="together-semester">
              {semesterLabel(semester)}
            </span>
            {next ? (
              <Link href={href({ semester: next })} className="inline-flex size-9 items-center justify-center rounded-full text-[#DCD9EA] hover:bg-white/10" aria-label={`Next semester: ${semesterLabel(next)}`}>
                <ChevronRight className="size-5" aria-hidden />
              </Link>
            ) : (
              <span className="inline-flex size-9 items-center justify-center text-white/20" aria-hidden>
                <ChevronRight className="size-5" />
              </span>
            )}
          </nav>
          <div className="flex flex-wrap items-center gap-2">
            <Link href="/show/setup" className={cn(pill, "hidden sm:inline-flex")}>
              <MonitorPlay className="size-4" aria-hidden />
              Show mode
            </Link>
            {/* Wrapped explains itself before it opens (the last two weeks of the semester). */}
            <Link href="/wrapped" className={pill}>
              <Sparkles className="size-4" aria-hidden />
              Your Wrapped
            </Link>
            <Link href={href({ view: view === "list" ? "quilt" : "list" })} className={pill} aria-current={view === "list" ? "page" : undefined}>
              {view === "list" ? <LayoutGrid className="size-4" aria-hidden /> : <List className="size-4" aria-hidden />}
              {view === "list" ? "Back to the sky" : "View as list"}
            </Link>
          </div>
        </div>
      </header>

      {view === "list" ? (
        <section className="relative mx-auto max-w-6xl px-4 pb-20 pt-10" aria-label="Events as a list">
          <QuiltList layout={layout} />
          <p className="mt-4 text-xs text-[#B9B5CC]">{QUILT_FOOTER}</p>
        </section>
      ) : (
        <>
          {sky ? (
            <section aria-label="The Constellation" className="relative -mt-4 sm:-mt-10">
              <div className="hidden sm:block">
                <SkyView sky={sky} semester={semester} lastWeek={lastWeek} countryNames={countryNames} hero intro />
              </div>
              {/* Phones: the sky plays as a picture; the Quilt below is the way to explore. */}
              <div className="pt-6 sm:hidden">
                <SkyView sky={phoneSky ?? sky} semester={semester} lastWeek={lastWeek} hero stage playFor={8000} />
              </div>
              <div className="mx-auto mt-4 max-w-6xl px-4">
                <LegendItems kind="sky" className="justify-center sm:justify-start" />
              </div>
            </section>
          ) : (
            <p className="relative mx-auto max-w-6xl px-4 py-24 text-center text-lg text-[#C9C5DD]">No events in this semester yet. The first stars are coming.</p>
          )}

          {layout.patches.length > 0 && (
            <section aria-labelledby="quilt-title" className="relative mx-auto max-w-[1400px] px-4 pb-24 pt-20 sm:pt-28">
              <div className="mb-8 flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
                <div className="flex flex-col gap-2">
                  <p className="text-[13px] font-semibold uppercase tracking-[.18em] text-[#FF7EC5]">The Semester Quilt</p>
                  <h2 id="quilt-title" className="text-3xl font-bold leading-tight tracking-tight sm:text-4xl lg:text-5xl">
                    Stitched together, week by week
                  </h2>
                  <p className="max-w-[56ch] text-[15px] text-[#C9C5DD]">
                    Every patch is an event. Every dot is someone who made it happen; the stitches around it are the people who came.
                  </p>
                </div>
                <Legend kind="quilt" />
              </div>
              <QuiltView layout={layout} big />
            </section>
          )}
        </>
      )}
    </div>
  );
}
