import type { Metadata } from "next";
import { NoteCard } from "@/components/site/NoteCard";
import { Quilt } from "@/components/site/Quilt";
import { CountryStrip, SemesterNumbers } from "@/components/site/SemesterNumbers";
import { ArrowLink, PageHero, SectionHeading } from "@/components/site/ui";
import { TOGETHER_PAGE } from "@/content/site/pages";
import { getLatestNotes, getQuilt, getSemesterStats } from "@/lib/public-data";
import { pageMetadata } from "@/lib/site/metadata";
import { PHOTOS } from "@/content/site/photos";

export const revalidate = 600;

// Volunteers' names appear here (each by their own Public setting) – kept out of search engines.
export const metadata: Metadata = pageMetadata({
  title: TOGETHER_PAGE.title,
  description: "How ESN MESA thanks its volunteers: notes, the Semester Quilt and this semester's numbers.",
  path: "/together",
  index: false,
});

export default async function TogetherPage() {
  const [notes, stats, quilt] = await Promise.all([getLatestNotes(60), getSemesterStats(), getQuilt()]);
  return (
    <>
      <PageHero title={TOGETHER_PAGE.title} colour="magenta" lead={<p>{TOGETHER_PAGE.lead}</p>} photo={PHOTOS.together} />

      {stats && (
        <section aria-labelledby="numbers-title" className="mt-12 bg-magenta py-16 text-paper sm:mt-16 sm:py-20">
          <div className="site-container flex flex-col gap-8">
            <h2 id="numbers-title" className="text-[19px] font-black uppercase tracking-[0.14em]">
              {stats.label}
            </h2>
            <SemesterNumbers stats={stats} />
            <CountryStrip stats={stats} />
          </div>
        </section>
      )}

      <section aria-labelledby="wall-title" className="site-container flex flex-col gap-8 py-16 sm:py-20">
        <SectionHeading id="wall-title" eyebrow="Sugar notes" title="Thank you, volunteers" accent="magenta">
          <p className="max-w-[60ch] text-[17px] text-quiet">{TOGETHER_PAGE.privacy}</p>
        </SectionHeading>
        {notes.length ? (
          // Masonry: 1 / 2 / 3 columns
          <div className="columns-1 gap-5 sm:columns-2 lg:columns-3">
            {notes.map((n) => (
              <div key={n.id} className="mb-5 break-inside-avoid">
                <NoteCard note={n} className="bg-mist" />
              </div>
            ))}
          </div>
        ) : (
          <p className="rounded-[20px] bg-mist p-6 text-[18px]">The first notes of the semester will show up here.</p>
        )}
      </section>

      {quilt.length > 0 && (
        <section aria-labelledby="quilt-title" className="site-container flex flex-col gap-8 pb-20">
          <SectionHeading id="quilt-title" eyebrow={stats?.label ?? "This semester"} title="The Semester Quilt" accent="magenta">
            <p className="max-w-[60ch] text-[17px] text-quiet">One patch per event in its category colour, one stitch per organiser (ring) and helper (dot).</p>
          </SectionHeading>
          <Quilt patches={quilt} />
          <ArrowLink href="/get-involved">Become one of them</ArrowLink>
        </section>
      )}
    </>
  );
}
