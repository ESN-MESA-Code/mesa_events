import type { Metadata } from "next";
import { LegendItems } from "@/components/together/Legend";
import { QuiltView } from "@/components/together/QuiltView";
import { SkyView } from "@/components/together/SkyView";
import { GlowField } from "@/components/site/GlowField";
import { NoteCard } from "@/components/site/NoteCard";
import { CountryStrip, SemesterNumbers } from "@/components/site/SemesterNumbers";
import { ArrowLink, PageHero, SectionHeading } from "@/components/site/ui";
import { TOGETHER_PAGE } from "@/content/site/pages";
import { PHOTOS } from "@/content/site/photos";
import { getLatestNotes, getPublicTogether, getSemesterStats } from "@/lib/public-data";
import { pageMetadata } from "@/lib/site/metadata";
import { BRIGHT_LINES, BRIGHT_STYLES } from "@/lib/site/bright";
import { buildQuilt } from "@/lib/together/quilt";
import { buildSky, insetSky, skyInputs } from "@/lib/together/sky";

export const revalidate = 600;

/** The newest notes shown on the page: three rows of three on wide screens. */
const NOTES = 9;

// Volunteers' names appear here (each by their own Public setting) – kept out of search engines.
export const metadata: Metadata = pageMetadata({
  title: TOGETHER_PAGE.title,
  description: "How ESN MESA thanks its volunteers: notes, the Semester Quilt and this semester's numbers.",
  path: "/together",
  index: false,
});

// The one Together page (2026-12-14: no longer in the internal app): the
// semester's numbers, the Constellation, the newest sugar notes and, at the
// end, the Semester Quilt.
export default async function TogetherPage() {
  const [notes, stats, together] = await Promise.all([getLatestNotes(NOTES), getSemesterStats(), getPublicTogether()]);
  const layout = together ? buildQuilt({ semester: { id: together.semester.id, label: "", starts_on: "", ends_on: "", weeks: together.semester.weeks, current_week: together.semester.currentWeek }, events: together.events }) : null;
  const inputs = together ? skyInputs(together.events) : null;
  const sky = inputs ? insetSky(buildSky(inputs, 1600, 680), 150, 70) : null;
  // Phones: the same people on a tall canvas, so the picture fills the screen.
  const phoneSky = inputs ? insetSky(buildSky(inputs, 900, 820), 40, 50) : null;

  return (
    <>
      <PageHero title={TOGETHER_PAGE.title} colour="magenta" lead={<p>{TOGETHER_PAGE.lead}</p>} photo={PHOTOS.together} />

      {stats && (
        <GlowField aria-labelledby="numbers-title" className="py-12 sm:py-16">
          <div className="site-container flex flex-col gap-8">
            <h2 id="numbers-title" className="text-[19px] font-black uppercase tracking-[0.14em] text-blue">
              {stats.label}
            </h2>
            <SemesterNumbers stats={stats} />
            <CountryStrip stats={stats} />
          </div>
        </GlowField>
      )}

      {together && sky && phoneSky && (
        <GlowField aria-labelledby="sky-title" className="pb-16 pt-12 sm:pt-16">
          <div className="site-container relative z-10">
            <SectionHeading id="sky-title" eyebrow={TOGETHER_PAGE.sky.eyebrow} title={TOGETHER_PAGE.sky.title} accent="magenta">
              <p className="max-w-[60ch] text-[17px] text-quiet">{TOGETHER_PAGE.sky.text}</p>
            </SectionHeading>
          </div>
          <div className="-mt-6 hidden sm:block">
            <SkyView sky={sky} semester={together.semester.id} lastWeek={together.semester.currentWeek} colors={BRIGHT_LINES} hero intro />
          </div>
          {/* Phones: the sky plays as a picture; the Quilt is the way to explore. */}
          <div className="pt-4 sm:hidden">
            <SkyView sky={phoneSky} semester={together.semester.id} lastWeek={together.semester.currentWeek} colors={BRIGHT_LINES} hero stage playFor={8000} />
          </div>
          <div className="site-container mt-5">
            <LegendItems kind="sky" palette={BRIGHT_STYLES} className="justify-center text-quiet" />
          </div>
        </GlowField>
      )}

      <section aria-labelledby="wall-title" className="site-container flex flex-col gap-8 py-16 sm:py-20">
        <SectionHeading id="wall-title" eyebrow="Sugar notes" title="Thank you, volunteers" accent="magenta">
          <p className="max-w-[60ch] text-[17px] text-quiet">{TOGETHER_PAGE.privacy}</p>
        </SectionHeading>
        {notes.length ? (
          // Masonry: 1 / 2 / 3 columns; phones show the newest four.
          <div className="columns-1 gap-5 sm:columns-2 lg:columns-3">
            {notes.map((n, i) => (
              <div key={n.id} className={i >= 4 ? "mb-5 hidden break-inside-avoid sm:block" : "mb-5 break-inside-avoid"}>
                <NoteCard note={n} />
              </div>
            ))}
          </div>
        ) : (
          <p className="rounded-[20px] bg-mist p-6 text-[18px]">The first notes of the semester will show up here.</p>
        )}
      </section>

      {layout && (
        <GlowField aria-labelledby="quilt-title" tone="cyan" className="py-16 sm:py-24">
          <div className="mx-auto flex w-full max-w-[1400px] flex-col gap-8 px-5 sm:px-8">
            <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
              <SectionHeading id="quilt-title" eyebrow={TOGETHER_PAGE.quilt.eyebrow} title={TOGETHER_PAGE.quilt.title} accent="cyan">
                <p className="max-w-[60ch] text-[17px] text-quiet">{TOGETHER_PAGE.quilt.text}</p>
              </SectionHeading>
              <LegendItems kind="quilt" palette={BRIGHT_STYLES} className="text-quiet" />
            </div>
            <QuiltView layout={layout} palette={BRIGHT_STYLES} big />
            <ArrowLink href="/get-involved" className="self-start text-[19px]">
              Become one of them
            </ArrowLink>
          </div>
        </GlowField>
      )}
    </>
  );
}
