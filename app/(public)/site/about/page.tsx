import type { Metadata } from "next";
import { ArrowLink, Pending, PageHero, Prose, SectionHeading } from "@/components/site/ui";
import { BUS_CALL_MD, BUS_CALL_TITLE, OUR_SECTION_MD, WELCOME_MD } from "@/content/site/copy.generated";
import { markdownHtml, markdownSections } from "@/lib/site/markdown";
import { pageMetadata } from "@/lib/site/metadata";
import { PHOTOS } from "@/content/site/photos";

export const revalidate = 900;

const description = "ESN MESA is the Erasmus Student Network section in Munich: volunteers helping Erasmus and international students have an amazing time in Munich since 1999.";

export const metadata: Metadata = pageMetadata({ title: "About us", description, path: "/about" });

export default function AboutPage() {
  const welcome = markdownSections(WELCOME_MD).filter((s) => /^What is ESN/.test(s.title));
  const [sectionIntro, ...sectionRest] = markdownSections(OUR_SECTION_MD);
  return (
    <>
      <PageHero title="About us" colour="blue" photo={PHOTOS.about} lead={<p>Students Helping Students – in Munich since 1999, part of the Erasmus Student Network since 2004.</p>} />

      <div className="site-container grid gap-12 py-16 sm:py-20 lg:grid-cols-2 lg:gap-16">
        {welcome.map((s) => (
          <section key={s.title} aria-label={s.title} className="flex flex-col gap-4">
            <h2 className="display text-[28px] leading-tight text-blue sm:text-[32px]">{s.title}</h2>
            <Prose html={markdownHtml(s.body)} />
          </section>
        ))}
        <section aria-labelledby="section-title" className="flex flex-col gap-4 lg:col-span-2">
          <h2 id="section-title" className="display text-[28px] leading-tight text-blue sm:text-[32px]">
            Our section
          </h2>
          {sectionIntro?.body && <Prose html={markdownHtml(sectionIntro.body)} />}
          {sectionRest.map((s) => (
            <Prose key={s.title} html={markdownHtml(s.body)} />
          ))}
        </section>
      </div>

      <section aria-labelledby="team-title" className="bg-mist py-16 sm:py-20">
        <div className="site-container flex flex-col gap-6">
          <SectionHeading id="team-title" eyebrow="Our team" title="Board and team leads" accent="cyan" />
          {/* TODO(content): board and team leads with photo and role (opt-in), and the team photo (consent). */}
          <Pending>Board and team leads with photos follow here once everyone has agreed to be shown.</Pending>
          <ArrowLink href="/contact">Position mailboxes</ArrowLink>
        </div>
      </section>

      <section aria-labelledby="partners-about" className="site-container flex flex-col gap-6 py-16 sm:py-20">
        <SectionHeading id="partners-about" eyebrow="Partners" title="Who supports us" accent="cyan" />
        <p className="max-w-[60ch] text-[17px] lg:text-[18px]">Local and national partners offer discounts to ESNcard holders; the Lokale Erasmus+ Initiativen of the DAAD support our work.</p>
        <ArrowLink href="/partners">Our partners and their deals</ArrowLink>
        <ArrowLink href="/partners#become-a-partner">Become a partner</ArrowLink>
        {/* TODO(content): time-bound call from the current site – ask the board whether it is still current. */}
        <aside lang="de" aria-labelledby="bus-call" className="mt-4 flex max-w-[760px] flex-col gap-3 rounded-[20px] border-2 border-blue p-6">
          <h3 id="bus-call" className="text-[20px] font-black text-blue">
            {BUS_CALL_TITLE}
          </h3>
          <Prose html={markdownHtml(BUS_CALL_MD)} className="text-[16px]" />
        </aside>
      </section>
    </>
  );
}
