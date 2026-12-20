import type { Metadata } from "next";
import { ArrowLink, ButtonLink, PageHero, Prose, SectionHeading } from "@/components/site/ui";
import { ToneField } from "@/components/site/ToneField";
import { ESNCARD_MD } from "@/content/site/copy.generated";
import { LOCAL_PARTNERS } from "@/content/site/partners";
import { SITE } from "@/content/site/site";
import { mapLink } from "@/lib/site/format";
import { markdownHtml, markdownSections } from "@/lib/site/markdown";
import { pageMetadata } from "@/lib/site/metadata";
import { PHOTOS } from "@/content/site/photos";

export const revalidate = 900;

const description = `Join the Erasmus Generation: what the ESNcard is, who can get one, and how to buy it in Munich (${SITE.esncardPrice}).`;

export const metadata: Metadata = pageMetadata({ title: "ESNcard", description, path: "/esncard" });

export default function EsncardPage() {
  // The current site's ESNcard text: "## Join the Erasmus Generation…" then ### sections.
  const [intro, ...sections] = markdownSections(ESNCARD_MD.replace(/^## .*\n+/, ""));
  return (
    <>
      <PageHero title="Join the Erasmus Generation, get your ESNcard!" colour="orange" eyebrow="ESNcard" photo={PHOTOS.esncard}>
        <div className="mt-2 flex flex-wrap items-center gap-x-8 gap-y-4">
          <p className="display text-[48px] leading-none text-[#A84600] lg:text-[64px]">{SITE.esncardPrice}</p>
          <p className="max-w-[40ch] text-[18px] font-bold">
            In our office, {SITE.office.street}, {SITE.office.hours.toLowerCase()}.
          </p>
        </div>
      </PageHero>

      <div className="site-container site-grid gap-y-12 py-14 sm:py-20">
        <div className="col-span-4 flex flex-col gap-12 sm:col-span-8 lg:col-span-7">
          {intro?.body && <Prose html={markdownHtml(intro.body)} />}
          {sections.map((s) => (
            <section key={s.title} aria-label={s.title} className="flex flex-col gap-4">
              <h2 className="display text-[28px] leading-tight text-blue sm:text-[32px]">{s.title}</h2>
              <Prose html={markdownHtml(s.body)} />
            </section>
          ))}
        </div>
        <aside className="col-span-4 sm:col-span-8 lg:col-span-4 lg:col-start-9" aria-labelledby="get-it">
          <ToneField as="div" card tone="orange" className="flex flex-col gap-4 rounded-[24px] p-7 lg:!sticky lg:top-28">
            <h2 id="get-it" className="display text-[26px] leading-tight text-blue">
              Get your card
            </h2>
            <dl className="flex flex-col gap-3 text-[17px]">
              <div>
                <dt className="font-black">Price</dt>
                <dd>{SITE.esncardPrice}</dd>
              </div>
              <div>
                <dt className="font-black">Where</dt>
                <dd>
                  {SITE.office.street}, {SITE.office.city}
                  <span className="block text-[15px]">{SITE.office.directions}</span>
                </dd>
              </div>
              <div>
                <dt className="font-black">When</dt>
                <dd>{SITE.office.hours}</dd>
              </div>
            </dl>
            <ArrowLink href={mapLink(SITE.office.mapQuery)}>
              Open map
            </ArrowLink>
            <ArrowLink href="/faq#esncard">
              ESNcard FAQ
            </ArrowLink>
            <ArrowLink href="https://esncard.org/">
              Discounts on ESNcard.org
            </ArrowLink>
          </ToneField>
        </aside>
      </div>

      {/* The partners have their own page (round 2026-12-19); here what the card brings, one link away. */}
      <ToneField aria-labelledby="partners-title" tone="orange" fill className="py-14 sm:py-16">
        <div className="site-container flex flex-col gap-6">
          <SectionHeading id="partners-title" eyebrow="With your ESNcard" title="Our partners" accent="orange" />
          <ul className="flex flex-wrap gap-2">
            {LOCAL_PARTNERS.map((p) => (
              <li key={p.name} className="rounded-full bg-paper px-4 py-2 text-[15px] font-black uppercase tracking-[0.03em] text-blue">
                {p.name}
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
            <ButtonLink href="/partners" variant="dark">
              Partners and their deals
            </ButtonLink>
            <ArrowLink href="/partners#become-a-partner">Become a partner</ArrowLink>
          </div>
        </div>
      </ToneField>
    </>
  );
}
