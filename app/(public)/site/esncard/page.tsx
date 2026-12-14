import type { Metadata } from "next";
import { ArrowLink, ButtonLink, PageHero, Prose, SectionHeading } from "@/components/site/ui";
import { GlowField } from "@/components/site/GlowField";
import { BECOME_PARTNER_MD, ESNCARD_MD } from "@/content/site/copy.generated";
import { LOCAL_PARTNERS, NATIONAL_PARTNERS, type Partner } from "@/content/site/partners";
import { mailbox, SITE } from "@/content/site/site";
import { mapLink } from "@/lib/site/format";
import { markdownHtml, markdownSections } from "@/lib/site/markdown";
import { pageMetadata } from "@/lib/site/metadata";
import { PHOTOS } from "@/content/site/photos";

export const revalidate = 900;

const description = `Join the Erasmus Generation: what the ESNcard is, who can get one, and how to buy it in Munich (${SITE.esncardPrice}).`;

export const metadata: Metadata = pageMetadata({ title: "ESNcard & partners", description, path: "/esncard" });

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
          <GlowField as="div" card tone="orange" className="flex flex-col gap-4 rounded-[24px] p-7 lg:!sticky lg:top-28">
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
          </GlowField>
        </aside>
      </div>

      <section id="partners" aria-labelledby="partners-title" className="scroll-mt-20 bg-mist py-16 sm:py-20">
        <div className="site-container flex flex-col gap-10">
          <SectionHeading id="partners-title" eyebrow="With your ESNcard" title="Our partners" accent="orange" />
          <PartnerList title="Local partners in Munich" partners={LOCAL_PARTNERS} />
          <PartnerList title="National partners (ESN Germany)" partners={NATIONAL_PARTNERS} />
          <p className="text-[17px]">
            More national partners on the{" "}
            <a href="https://esn-germany.de/for-partners" target="_blank" rel="noopener" className="font-bold text-blue underline underline-offset-4">
              ESN Germany partner site<span className="sr-only"> (opens in a new tab)</span>
            </a>
            , international ones on{" "}
            <a href="https://esncard.org/" target="_blank" rel="noopener" className="font-bold text-blue underline underline-offset-4">
              ESNcard.org<span className="sr-only"> (opens in a new tab)</span>
            </a>
            .
          </p>
        </div>
      </section>

      <section aria-labelledby="become-a-partner-title" id="become-a-partner" className="site-container flex scroll-mt-28 flex-col gap-8 py-16 sm:py-20">
        <SectionHeading id="become-a-partner-title" eyebrow="For companies" title="Become a partner!" accent="orange" />
        <Prose html={markdownHtml(BECOME_PARTNER_MD)} />
        <div className="flex flex-col gap-2 rounded-[20px] bg-mist p-6 text-[18px] sm:flex-row sm:items-center sm:gap-6">
          <p>
            Write to our Partnership Manager: <strong>{mailbox("partnership")}</strong>
          </p>
          <ButtonLink href="/contact" variant="outline-dark">
            All contacts
          </ButtonLink>
        </div>
      </section>
    </>
  );
}

function PartnerList({ title, partners }: { title: string; partners: Partner[] }) {
  return (
    <div className="flex flex-col gap-5">
      <h3 className="text-[22px] font-black">{title}</h3>
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {partners.map((p) => (
          <li key={p.name} className="flex flex-col gap-3 rounded-[20px] bg-paper p-6">
            <span className="text-[19px] font-black uppercase tracking-[0.03em] text-blue">{p.name}</span>
            {p.deal && <p className="whitespace-pre-line text-[16px] leading-relaxed">{p.deal}</p>}
            <ArrowLink href={p.url} className="mt-auto text-[16px]">
              Website
            </ArrowLink>
          </li>
        ))}
      </ul>
    </div>
  );
}
