import type { Metadata } from "next";
import { ToneField } from "@/components/site/ToneField";
import { NoteCard } from "@/components/site/NoteCard";
import { CountryStrip, SemesterNumbers } from "@/components/site/SemesterNumbers";
import { ArrowLink, PageHero, SectionHeading } from "@/components/site/ui";
import { TOGETHER_PAGE } from "@/content/site/pages";
import { PHOTOS } from "@/content/site/photos";
import { getLatestNotes, getSemesterStats } from "@/lib/public-data";
import { pageMetadata } from "@/lib/site/metadata";

export const revalidate = 600;

/** The newest notes shown on the page: three rows of three on wide screens. */
const NOTES = 9;

// Volunteers' names appear here (each by their own Public setting) – kept out of search engines.
export const metadata: Metadata = pageMetadata({
  title: TOGETHER_PAGE.title,
  description: "How ESN MESA thanks its volunteers: notes and this semester's numbers.",
  path: "/together",
  index: false,
});

// The one Together page (2026-12-14: no longer in the internal app): the
// semester's numbers and the newest sugar notes (round 2026-12-19: without
// the Constellation and the Semester Quilt).
export default async function TogetherPage() {
  const [notes, stats] = await Promise.all([getLatestNotes(NOTES), getSemesterStats()]);

  return (
    <>
      <PageHero title={TOGETHER_PAGE.title} colour="magenta" lead={<p>{TOGETHER_PAGE.lead}</p>} photo={PHOTOS.together} />

      {stats && (
        <ToneField aria-labelledby="numbers-title" tone="magenta" fill className="py-12 sm:py-16">
          <div className="site-container flex flex-col gap-8">
            <h2 id="numbers-title" className="text-[19px] font-black uppercase tracking-[0.14em] text-blue">
              {stats.label}
            </h2>
            <SemesterNumbers stats={stats} />
            <CountryStrip stats={stats} />
          </div>
        </ToneField>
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
        <ArrowLink href="/get-involved" className="self-start text-[19px]">
          Become one of them
        </ArrowLink>
      </section>

    </>
  );
}
